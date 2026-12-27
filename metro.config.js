const { getDefaultConfig, mergeConfig } = require('@react-native/metro-config')

/**
 * Metro configuration
 * https://facebook.github.io/metro/docs/configuration
 *
 * @type {import('metro-config').MetroConfig}
 */
const config = {
  resolver: {
    // Native intermediates grow into thousands of directories after the first
    // Gradle build. They contain no JS sources and must not consume file watches.
    blockList: [
      /[/\\]android[/\\](?:.*[/\\])?(?:build|\.cxx|\.gradle)[/\\].*/,
      /[/\\]third_party[/\\]immersive-folia[/\\](?:node_modules|upstream)[/\\].*/,
      new RegExp(`${__dirname.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[/\\\\]build[/\\\\].*`),
    ],
    extraNodeModules: {
      // crypto: require.resolve('react-native-quick-crypto'),
      // stream: require.resolve('stream-browserify'),
      buffer: require.resolve('@craftzdog/react-native-buffer'),
    },
  },
}

module.exports = mergeConfig(getDefaultConfig(__dirname), config)
