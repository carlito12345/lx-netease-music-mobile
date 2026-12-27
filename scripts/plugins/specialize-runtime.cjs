// Compile one selected function from the maintained private source; other render branches disappear.
module.exports = function specializeRuntime(babel, source, filename, spec = {}) {
  const t = babel.types
  const ast = babel.parseSync(source, { filename, configFile: false, babelrc: false, parserOpts: { sourceType: 'module', plugins: ['typescript', 'jsx'] } })
  const names = spec.bindings ?? {}, seen = new Set()
  if (spec.exports) babel.traverse(ast, {
    ExportDefaultDeclaration(path) { if (!spec.exports.includes('default')) path.remove() },
    ExportNamedDeclaration(path) {
      const declaration = path.node.declaration
      if (declaration?.id && !spec.exports.includes(declaration.id.name)) path.replaceWith(declaration)
    },
  })
  babel.traverse(ast, {
    Scopable(path) {
      for (const [name, value] of Object.entries(names)) {
        const binding = path.scope.getOwnBinding(name)
        if (!binding || seen.has(binding)) continue
        seen.add(binding)
        for (const reference of binding.referencePaths) reference.replaceWith(t.valueToNode(value))
      }
    },
    StringLiteral(path) { if (Object.hasOwn(spec.strings ?? {}, path.node.value)) path.node.value = spec.strings[path.node.value] },
  })
  const truth = (path, visited = new Set()) => {
    const result = path.evaluate()
    if (result.confident) return !!result.value
    if (path.isIdentifier()) {
      const binding = path.scope.getBinding(path.node.name)
      if (binding?.constant && binding.path.isVariableDeclarator() && !visited.has(binding)) {
        visited.add(binding); return truth(binding.path.get('init'), visited)
      }
    }
    if (path.isLogicalExpression()) {
      const left = truth(path.get('left'), new Set(visited)), right = truth(path.get('right'), new Set(visited))
      if (path.node.operator === '&&') return left === false || right === false ? false : left === true && right === true ? true : undefined
      if (path.node.operator === '||') return left === true || right === true ? true : left === false && right === false ? false : undefined
    }
    if (path.isUnaryExpression({ operator: '!' })) { const value = truth(path.get('argument'), visited); return value === undefined ? undefined : !value }
  }
  const effects = path => {
    let value = false
    const mark = () => { value = true }
    if (path.isCallExpression() || path.isNewExpression() || path.isAssignmentExpression() || path.isUpdateExpression()) return true
    path.traverse({ CallExpression: mark, NewExpression: mark, AssignmentExpression: mark, UpdateExpression: mark, AwaitExpression: mark, YieldExpression: mark })
    return value
  }
  for (let pass = 0; pass < 4; pass++) {
    babel.traverse(ast, {
      Program(path) { path.scope.crawl() },
      IfStatement: { exit(path) {
        const value = truth(path.get('test'))
        if (value !== undefined) {
          const selected = value ? path.node.consequent : path.node.alternate
          const nodes = [...(effects(path.get('test')) ? [t.expressionStatement(path.node.test)] : []), ...(selected ? [selected] : [])]
          if (nodes.length) path.replaceWithMultiple(nodes); else path.remove()
        }
      } },
      ConditionalExpression: { exit(path) {
        const value = truth(path.get('test'))
        if (value !== undefined) { const selected = value ? path.node.consequent : path.node.alternate; path.replaceWith(effects(path.get('test')) ? t.sequenceExpression([path.node.test, selected]) : selected) }
      } },
      LogicalExpression: { exit(path) {
        const left = truth(path.get('left'))
        if (path.node.operator === '&&' && left !== undefined) path.replaceWith(left ? effects(path.get('left')) ? t.sequenceExpression([path.node.left, path.node.right]) : path.node.right : path.node.left)
        else if (path.node.operator === '||' && left !== undefined) path.replaceWith(left ? path.node.left : effects(path.get('left')) ? t.sequenceExpression([path.node.left, path.node.right]) : path.node.right)
      } },
      ImportDeclaration: { exit(path) {
        if (!path.node.specifiers.length) return
        for (const item of path.get('specifiers')) if (!path.scope.getBinding(item.node.local.name)?.referenced) item.remove()
        if (!path.node.specifiers.length) path.remove()
      } },
      FunctionDeclaration: { exit(path) {
        if (!path.parentPath.isExportDeclaration() && path.node.id && !path.scope.parent?.getBinding(path.node.id.name)?.referenced) path.remove()
      } },
    })
  }
  return ast
}
