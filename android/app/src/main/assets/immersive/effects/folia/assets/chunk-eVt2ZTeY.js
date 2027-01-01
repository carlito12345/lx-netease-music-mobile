import{a as e,n as t}from"./chunk-xqsIvxiP.js";import{n}from"./chunk-MuCcCtwi.js";import{A as r,C as i,E as a,F as o,O as s,R as c,Wt as l,Y as u,gn as d,on as f,tt as p,vn as m,w as h}from"./entry-C7WIIZLc.js";import{$ as g,A as _,B as ee,Ct as v,D as y,E as te,F as ne,G as re,H as ie,I as b,K as x,O as S,Q as ae,St as C,Tt as w,U as oe,V as T,W as se,X as ce,Y as le,_ as ue,at as de,b as fe,bt as pe,c as me,ft as he,gt as ge,h as _e,ht as ve,it as ye,k as be,l as xe,m as E,mt as D,n as Se,ot as Ce,q as we,s as O,st as k,tt as Te,ut as Ee,w as De,wt as A,x as Oe,xt as ke,y as Ae,yt as j,z as M}from"./chunk-DffoWR_G.js";import{t as je}from"./chunk-CRRosIsl.js";import{A as Me,C as Ne,D as Pe,E as Fe,M as Ie,O as Le,S as Re,T as N,_ as ze,a as Be,b as Ve,c as He,d as Ue,f as We,g as Ge,h as Ke,i as qe,j as Je,k as Ye,l as Xe,m as Ze,n as P,o as Qe,p as $e,r as et,s as tt,u as F,v as nt,w as rt,x as it,y as at}from"./chunk-B0U0iMiK.js";import{t as ot}from"./chunk-DAmmEGRy.js";var st={type:`change`},ct={type:`start`},lt={type:`end`},ut=new Te,dt=new le,ft=Math.cos(70*T.DEG2RAD),I=new v,L=2*Math.PI,R={NONE:-1,ROTATE:0,DOLLY:1,PAN:2,TOUCH_ROTATE:3,TOUCH_PAN:4,TOUCH_DOLLY_PAN:5,TOUCH_DOLLY_ROTATE:6},pt=1e-6,mt=class extends ue{constructor(e,t=null){super(e,t),this.state=R.NONE,this.target=new v,this.cursor=new v,this.minDistance=0,this.maxDistance=1/0,this.minZoom=0,this.maxZoom=1/0,this.minTargetRadius=0,this.maxTargetRadius=1/0,this.minPolarAngle=0,this.maxPolarAngle=Math.PI,this.minAzimuthAngle=-1/0,this.maxAzimuthAngle=1/0,this.enableDamping=!1,this.dampingFactor=.05,this.enableZoom=!0,this.zoomSpeed=1,this.enableRotate=!0,this.rotateSpeed=1,this.keyRotateSpeed=1,this.enablePan=!0,this.panSpeed=1,this.screenSpacePanning=!0,this.keyPanSpeed=7,this.zoomToCursor=!1,this.autoRotate=!1,this.autoRotateSpeed=2,this.keys={LEFT:`ArrowLeft`,UP:`ArrowUp`,RIGHT:`ArrowRight`,BOTTOM:`ArrowDown`},this.mouseButtons={LEFT:M.ROTATE,MIDDLE:M.DOLLY,RIGHT:M.PAN},this.touches={ONE:D.ROTATE,TWO:D.DOLLY_PAN},this.target0=this.target.clone(),this.position0=this.object.position.clone(),this.zoom0=this.object.zoom,this._cursorStyle=`auto`,this._domElementKeyEvents=null,this._lastPosition=new v,this._lastQuaternion=new g,this._lastTargetPosition=new v,this._quat=new g().setFromUnitVectors(e.up,new v(0,1,0)),this._quatInverse=this._quat.clone().invert(),this._spherical=new he,this._sphericalDelta=new he,this._scale=1,this._panOffset=new v,this._rotateStart=new C,this._rotateEnd=new C,this._rotateDelta=new C,this._panStart=new C,this._panEnd=new C,this._panDelta=new C,this._dollyStart=new C,this._dollyEnd=new C,this._dollyDelta=new C,this._dollyDirection=new v,this._mouse=new C,this._performCursorZoom=!1,this._pointers=[],this._pointerPositions={},this._controlActive=!1,this._onPointerMove=gt.bind(this),this._onPointerDown=ht.bind(this),this._onPointerUp=_t.bind(this),this._onContextMenu=wt.bind(this),this._onMouseWheel=bt.bind(this),this._onKeyDown=xt.bind(this),this._onTouchStart=St.bind(this),this._onTouchMove=Ct.bind(this),this._onMouseDown=vt.bind(this),this._onMouseMove=yt.bind(this),this._interceptControlDown=Tt.bind(this),this._interceptControlUp=Et.bind(this),this.domElement!==null&&this.connect(this.domElement),this.update()}set cursorStyle(e){this._cursorStyle=e,e===`grab`?this.domElement.style.cursor=`grab`:this.domElement.style.cursor=`auto`}get cursorStyle(){return this._cursorStyle}connect(e){super.connect(e),this.domElement.addEventListener(`pointerdown`,this._onPointerDown),this.domElement.addEventListener(`pointercancel`,this._onPointerUp),this.domElement.addEventListener(`contextmenu`,this._onContextMenu),this.domElement.addEventListener(`wheel`,this._onMouseWheel,{passive:!1}),this.domElement.getRootNode().addEventListener(`keydown`,this._interceptControlDown,{passive:!0,capture:!0}),this.domElement.style.touchAction=`none`}disconnect(){this.domElement.removeEventListener(`pointerdown`,this._onPointerDown),this.domElement.ownerDocument.removeEventListener(`pointermove`,this._onPointerMove),this.domElement.ownerDocument.removeEventListener(`pointerup`,this._onPointerUp),this.domElement.removeEventListener(`pointercancel`,this._onPointerUp),this.domElement.removeEventListener(`wheel`,this._onMouseWheel),this.domElement.removeEventListener(`contextmenu`,this._onContextMenu),this.stopListenToKeyEvents(),this.domElement.getRootNode().removeEventListener(`keydown`,this._interceptControlDown,{capture:!0}),this.domElement.style.touchAction=``}dispose(){this.disconnect()}getPolarAngle(){return this._spherical.phi}getAzimuthalAngle(){return this._spherical.theta}getDistance(){return this.object.position.distanceTo(this.target)}listenToKeyEvents(e){e.addEventListener(`keydown`,this._onKeyDown),this._domElementKeyEvents=e}stopListenToKeyEvents(){this._domElementKeyEvents!==null&&(this._domElementKeyEvents.removeEventListener(`keydown`,this._onKeyDown),this._domElementKeyEvents=null)}saveState(){this.target0.copy(this.target),this.position0.copy(this.object.position),this.zoom0=this.object.zoom}reset(){this.target.copy(this.target0),this.object.position.copy(this.position0),this.object.zoom=this.zoom0,this.object.updateProjectionMatrix(),this.dispatchEvent(st),this.update(),this.state=R.NONE}pan(e,t){this._pan(e,t),this.update()}dollyIn(e){this._dollyIn(e),this.update()}dollyOut(e){this._dollyOut(e),this.update()}rotateLeft(e){this._rotateLeft(e),this.update()}rotateUp(e){this._rotateUp(e),this.update()}update(e=null){let t=this.object.position;I.copy(t).sub(this.target),I.applyQuaternion(this._quat),this._spherical.setFromVector3(I),this.autoRotate&&this.state===R.NONE&&this._rotateLeft(this._getAutoRotationAngle(e)),this.enableDamping?(this._spherical.theta+=this._sphericalDelta.theta*this.dampingFactor,this._spherical.phi+=this._sphericalDelta.phi*this.dampingFactor):(this._spherical.theta+=this._sphericalDelta.theta,this._spherical.phi+=this._sphericalDelta.phi);let n=this.minAzimuthAngle,r=this.maxAzimuthAngle;isFinite(n)&&isFinite(r)&&(n<-Math.PI?n+=L:n>Math.PI&&(n-=L),r<-Math.PI?r+=L:r>Math.PI&&(r-=L),n<=r?this._spherical.theta=Math.max(n,Math.min(r,this._spherical.theta)):this._spherical.theta=this._spherical.theta>(n+r)/2?Math.max(n,this._spherical.theta):Math.min(r,this._spherical.theta)),this._spherical.phi=Math.max(this.minPolarAngle,Math.min(this.maxPolarAngle,this._spherical.phi)),this._spherical.makeSafe(),this.enableDamping===!0?this.target.addScaledVector(this._panOffset,this.dampingFactor):this.target.add(this._panOffset),this.target.sub(this.cursor),this.target.clampLength(this.minTargetRadius,this.maxTargetRadius),this.target.add(this.cursor);let i=!1;if(this.zoomToCursor&&this._performCursorZoom||this.object.isOrthographicCamera)this._spherical.radius=this._clampDistance(this._spherical.radius);else{let e=this._spherical.radius;this._spherical.radius=this._clampDistance(this._spherical.radius*this._scale),i=e!=this._spherical.radius}if(I.setFromSpherical(this._spherical),I.applyQuaternion(this._quatInverse),t.copy(this.target).add(I),this.object.lookAt(this.target),this.enableDamping===!0?(this._sphericalDelta.theta*=1-this.dampingFactor,this._sphericalDelta.phi*=1-this.dampingFactor,this._panOffset.multiplyScalar(1-this.dampingFactor)):(this._sphericalDelta.set(0,0,0),this._panOffset.set(0,0,0)),this.zoomToCursor&&this._performCursorZoom){let e=null;if(this.object.isPerspectiveCamera){let t=I.length();e=this._clampDistance(t*this._scale);let n=t-e;this.object.position.addScaledVector(this._dollyDirection,n),this.object.updateMatrixWorld(),i=!!n}else if(this.object.isOrthographicCamera){let t=new v(this._mouse.x,this._mouse.y,0);t.unproject(this.object);let n=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),this.object.updateProjectionMatrix(),i=n!==this.object.zoom;let r=new v(this._mouse.x,this._mouse.y,0);r.unproject(this.object),this.object.position.sub(r).add(t),this.object.updateMatrixWorld(),e=I.length()}else console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - zoom to cursor disabled.`),this.zoomToCursor=!1;e!==null&&(this.screenSpacePanning?this.target.set(0,0,-1).transformDirection(this.object.matrix).multiplyScalar(e).add(this.object.position):(ut.origin.copy(this.object.position),ut.direction.set(0,0,-1).transformDirection(this.object.matrix),Math.abs(this.object.up.dot(ut.direction))<ft?this.object.lookAt(this.target):(dt.setFromNormalAndCoplanarPoint(this.object.up,this.target),ut.intersectPlane(dt,this.target))))}else if(this.object.isOrthographicCamera){let e=this.object.zoom;this.object.zoom=Math.max(this.minZoom,Math.min(this.maxZoom,this.object.zoom/this._scale)),e!==this.object.zoom&&(this.object.updateProjectionMatrix(),i=!0)}return this._scale=1,this._performCursorZoom=!1,i||this._lastPosition.distanceToSquared(this.object.position)>pt||8*(1-this._lastQuaternion.dot(this.object.quaternion))>pt||this._lastTargetPosition.distanceToSquared(this.target)>pt?(this.dispatchEvent(st),this._lastPosition.copy(this.object.position),this._lastQuaternion.copy(this.object.quaternion),this._lastTargetPosition.copy(this.target),!0):!1}_getAutoRotationAngle(e){return e===null?L/60/60*this.autoRotateSpeed:L/60*this.autoRotateSpeed*e}_getZoomScale(e){let t=Math.abs(e*.01);return .95**(this.zoomSpeed*t)}_rotateLeft(e){this._sphericalDelta.theta-=e}_rotateUp(e){this._sphericalDelta.phi-=e}_panLeft(e,t){I.setFromMatrixColumn(t,0),I.multiplyScalar(-e),this._panOffset.add(I)}_panUp(e,t){this.screenSpacePanning===!0?I.setFromMatrixColumn(t,1):(I.setFromMatrixColumn(t,0),I.crossVectors(this.object.up,I)),I.multiplyScalar(e),this._panOffset.add(I)}_pan(e,t){let n=this.domElement;if(this.object.isPerspectiveCamera){let r=this.object.position;I.copy(r).sub(this.target);let i=I.length();i*=Math.tan(this.object.fov/2*Math.PI/180),this._panLeft(2*e*i/n.clientHeight,this.object.matrix),this._panUp(2*t*i/n.clientHeight,this.object.matrix)}else this.object.isOrthographicCamera?(this._panLeft(e*(this.object.right-this.object.left)/this.object.zoom/n.clientWidth,this.object.matrix),this._panUp(t*(this.object.top-this.object.bottom)/this.object.zoom/n.clientHeight,this.object.matrix)):(console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - pan disabled.`),this.enablePan=!1)}_dollyOut(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale/=e:(console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled.`),this.enableZoom=!1)}_dollyIn(e){this.object.isPerspectiveCamera||this.object.isOrthographicCamera?this._scale*=e:(console.warn(`WARNING: OrbitControls.js encountered an unknown camera type - dolly/zoom disabled.`),this.enableZoom=!1)}_updateZoomParameters(e,t){if(!this.zoomToCursor)return;this._performCursorZoom=!0;let n=this.domElement.getBoundingClientRect(),r=e-n.left,i=t-n.top,a=n.width,o=n.height;this._mouse.x=r/a*2-1,this._mouse.y=-(i/o)*2+1,this._dollyDirection.set(this._mouse.x,this._mouse.y,1).unproject(this.object).sub(this.object.position).normalize()}_clampDistance(e){return Math.max(this.minDistance,Math.min(this.maxDistance,e))}_handleMouseDownRotate(e){this._rotateStart.set(e.clientX,e.clientY)}_handleMouseDownDolly(e){this._updateZoomParameters(e.clientX,e.clientX),this._dollyStart.set(e.clientX,e.clientY)}_handleMouseDownPan(e){this._panStart.set(e.clientX,e.clientY)}_handleMouseMoveRotate(e){this._rotateEnd.set(e.clientX,e.clientY),this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(L*this._rotateDelta.x/t.clientHeight),this._rotateUp(L*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd),this.update()}_handleMouseMoveDolly(e){this._dollyEnd.set(e.clientX,e.clientY),this._dollyDelta.subVectors(this._dollyEnd,this._dollyStart),this._dollyDelta.y>0?this._dollyOut(this._getZoomScale(this._dollyDelta.y)):this._dollyDelta.y<0&&this._dollyIn(this._getZoomScale(this._dollyDelta.y)),this._dollyStart.copy(this._dollyEnd),this.update()}_handleMouseMovePan(e){this._panEnd.set(e.clientX,e.clientY),this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd),this.update()}_handleMouseWheel(e){this._updateZoomParameters(e.clientX,e.clientY),e.deltaY<0?this._dollyIn(this._getZoomScale(e.deltaY)):e.deltaY>0&&this._dollyOut(this._getZoomScale(e.deltaY)),this.update()}_handleKeyDown(e){let t=!1;switch(e.code){case this.keys.UP:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(L*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,this.keyPanSpeed),t=!0;break;case this.keys.BOTTOM:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateUp(-L*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(0,-this.keyPanSpeed),t=!0;break;case this.keys.LEFT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(L*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(this.keyPanSpeed,0),t=!0;break;case this.keys.RIGHT:e.ctrlKey||e.metaKey||e.shiftKey?this.enableRotate&&this._rotateLeft(-L*this.keyRotateSpeed/this.domElement.clientHeight):this.enablePan&&this._pan(-this.keyPanSpeed,0),t=!0}t&&(e.preventDefault(),this.update())}_handleTouchStartRotate(e){if(this._pointers.length===1)this._rotateStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._rotateStart.set(n,r)}}_handleTouchStartPan(e){if(this._pointers.length===1)this._panStart.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._panStart.set(n,r)}}_handleTouchStartDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,r=e.pageY-t.y,i=Math.sqrt(n*n+r*r);this._dollyStart.set(0,i)}_handleTouchStartDollyPan(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enablePan&&this._handleTouchStartPan(e)}_handleTouchStartDollyRotate(e){this.enableZoom&&this._handleTouchStartDolly(e),this.enableRotate&&this._handleTouchStartRotate(e)}_handleTouchMoveRotate(e){if(this._pointers.length==1)this._rotateEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._rotateEnd.set(n,r)}this._rotateDelta.subVectors(this._rotateEnd,this._rotateStart).multiplyScalar(this.rotateSpeed);let t=this.domElement;this._rotateLeft(L*this._rotateDelta.x/t.clientHeight),this._rotateUp(L*this._rotateDelta.y/t.clientHeight),this._rotateStart.copy(this._rotateEnd)}_handleTouchMovePan(e){if(this._pointers.length===1)this._panEnd.set(e.pageX,e.pageY);else{let t=this._getSecondPointerPosition(e),n=.5*(e.pageX+t.x),r=.5*(e.pageY+t.y);this._panEnd.set(n,r)}this._panDelta.subVectors(this._panEnd,this._panStart).multiplyScalar(this.panSpeed),this._pan(this._panDelta.x,this._panDelta.y),this._panStart.copy(this._panEnd)}_handleTouchMoveDolly(e){let t=this._getSecondPointerPosition(e),n=e.pageX-t.x,r=e.pageY-t.y,i=Math.sqrt(n*n+r*r);this._dollyEnd.set(0,i),this._dollyDelta.set(0,(this._dollyEnd.y/this._dollyStart.y)**+this.zoomSpeed),this._dollyOut(this._dollyDelta.y),this._dollyStart.copy(this._dollyEnd);let a=(e.pageX+t.x)*.5,o=(e.pageY+t.y)*.5;this._updateZoomParameters(a,o)}_handleTouchMoveDollyPan(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enablePan&&this._handleTouchMovePan(e)}_handleTouchMoveDollyRotate(e){this.enableZoom&&this._handleTouchMoveDolly(e),this.enableRotate&&this._handleTouchMoveRotate(e)}_addPointer(e){this._pointers.push(e.pointerId)}_removePointer(e){delete this._pointerPositions[e.pointerId];for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId){this._pointers.splice(t,1);return}}_isTrackingPointer(e){for(let t=0;t<this._pointers.length;t++)if(this._pointers[t]==e.pointerId)return!0;return!1}_trackPointer(e){let t=this._pointerPositions[e.pointerId];t===void 0&&(t=new C,this._pointerPositions[e.pointerId]=t),t.set(e.pageX,e.pageY)}_getSecondPointerPosition(e){let t=e.pointerId===this._pointers[0]?this._pointers[1]:this._pointers[0];return this._pointerPositions[t]}_customWheelEvent(e){let t=e.deltaMode,n={clientX:e.clientX,clientY:e.clientY,deltaY:e.deltaY};switch(t){case 1:n.deltaY*=16;break;case 2:n.deltaY*=100}return e.ctrlKey&&!this._controlActive&&(n.deltaY*=10),n}};function ht(e){this.enabled!==!1&&(this._pointers.length===0&&(this.domElement.setPointerCapture(e.pointerId),this.domElement.ownerDocument.addEventListener(`pointermove`,this._onPointerMove),this.domElement.ownerDocument.addEventListener(`pointerup`,this._onPointerUp)),!this._isTrackingPointer(e)&&(this._addPointer(e),e.pointerType===`touch`?this._onTouchStart(e):this._onMouseDown(e),this._cursorStyle===`grab`&&(this.domElement.style.cursor=`grabbing`)))}function gt(e){this.enabled!==!1&&(e.pointerType===`touch`?this._onTouchMove(e):this._onMouseMove(e))}function _t(e){switch(this._removePointer(e),this._pointers.length){case 0:this.domElement.releasePointerCapture(e.pointerId),this.domElement.ownerDocument.removeEventListener(`pointermove`,this._onPointerMove),this.domElement.ownerDocument.removeEventListener(`pointerup`,this._onPointerUp),this.dispatchEvent(lt),this.state=R.NONE,this._cursorStyle===`grab`&&(this.domElement.style.cursor=`grab`);break;case 1:let t=this._pointers[0],n=this._pointerPositions[t];this._onTouchStart({pointerId:t,pageX:n.x,pageY:n.y})}}function vt(e){let t;switch(e.button){case 0:t=this.mouseButtons.LEFT;break;case 1:t=this.mouseButtons.MIDDLE;break;case 2:t=this.mouseButtons.RIGHT;break;default:t=-1}switch(t){case M.DOLLY:if(this.enableZoom===!1)return;this._handleMouseDownDolly(e),this.state=R.DOLLY;break;case M.ROTATE:if(e.ctrlKey||e.metaKey||e.shiftKey){if(this.enablePan===!1)return;this._handleMouseDownPan(e),this.state=R.PAN}else{if(this.enableRotate===!1)return;this._handleMouseDownRotate(e),this.state=R.ROTATE}break;case M.PAN:if(e.ctrlKey||e.metaKey||e.shiftKey){if(this.enableRotate===!1)return;this._handleMouseDownRotate(e),this.state=R.ROTATE}else{if(this.enablePan===!1)return;this._handleMouseDownPan(e),this.state=R.PAN}break;default:this.state=R.NONE}this.state!==R.NONE&&this.dispatchEvent(ct)}function yt(e){switch(this.state){case R.ROTATE:if(this.enableRotate===!1)return;this._handleMouseMoveRotate(e);break;case R.DOLLY:if(this.enableZoom===!1)return;this._handleMouseMoveDolly(e);break;case R.PAN:if(this.enablePan===!1)return;this._handleMouseMovePan(e)}}function bt(e){this.enabled!==!1&&this.enableZoom!==!1&&this.state===R.NONE&&(e.preventDefault(),this.dispatchEvent(ct),this._handleMouseWheel(this._customWheelEvent(e)),this.dispatchEvent(lt))}function xt(e){this.enabled!==!1&&this._handleKeyDown(e)}function St(e){switch(this._trackPointer(e),this._pointers.length){case 1:switch(this.touches.ONE){case D.ROTATE:if(this.enableRotate===!1)return;this._handleTouchStartRotate(e),this.state=R.TOUCH_ROTATE;break;case D.PAN:if(this.enablePan===!1)return;this._handleTouchStartPan(e),this.state=R.TOUCH_PAN;break;default:this.state=R.NONE}break;case 2:switch(this.touches.TWO){case D.DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchStartDollyPan(e),this.state=R.TOUCH_DOLLY_PAN;break;case D.DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchStartDollyRotate(e),this.state=R.TOUCH_DOLLY_ROTATE;break;default:this.state=R.NONE}break;default:this.state=R.NONE}this.state!==R.NONE&&this.dispatchEvent(ct)}function Ct(e){switch(this._trackPointer(e),this.state){case R.TOUCH_ROTATE:if(this.enableRotate===!1)return;this._handleTouchMoveRotate(e),this.update();break;case R.TOUCH_PAN:if(this.enablePan===!1)return;this._handleTouchMovePan(e),this.update();break;case R.TOUCH_DOLLY_PAN:if(this.enableZoom===!1&&this.enablePan===!1)return;this._handleTouchMoveDollyPan(e),this.update();break;case R.TOUCH_DOLLY_ROTATE:if(this.enableZoom===!1&&this.enableRotate===!1)return;this._handleTouchMoveDollyRotate(e),this.update();break;default:this.state=R.NONE}}function wt(e){this.enabled!==!1&&e.preventDefault()}function Tt(e){e.key===`Control`&&(this._controlActive=!0,this.domElement.getRootNode().addEventListener(`keyup`,this._interceptControlUp,{passive:!0,capture:!0}))}function Et(e){e.key===`Control`&&(this._controlActive=!1,this.domElement.getRootNode().removeEventListener(`keyup`,this._interceptControlUp,{passive:!0,capture:!0}))}var z=Math.PI/180,B={azimuthRange:75*z,minElevation:20*z,maxElevation:70*z,minZoom:.75,maxZoom:3.6,pan:5,idleReturnSeconds:8},Dt=4,Ot=e=>{let t=(t,n)=>Math.sin(e/t*Math.PI*2+n);return{azimuth:15*t(67,0)+5*t(29,1.3),elevation:4*t(47,.7),zoom:Math.exp(.08*t(41,2.1)),panX:.45*t(53,.4),panZ:.3*t(71,2.6)}},kt=.02,At=.05,jt=60,Mt=(e,t)=>new v(Math.sin(e)*Math.cos(t),Math.sin(t),Math.cos(e)*Math.cos(t)),V=(e,t,n)=>Math.min(n,Math.max(t,e)),Nt=(e,t)=>e===t||!!e&&!!t&&Math.abs(e.azimuth-t.azimuth)<1e-4&&Math.abs(e.elevation-t.elevation)<1e-4&&Math.abs(e.zoom-t.zoom)<1e-5&&Math.abs(e.panX-t.panX)<1e-4&&Math.abs(e.panZ-t.panZ)<1e-4,Pt=class{constructor(){l(this,`camera`,void 0),l(this,`controls`,null),l(this,`base`,new v),l(this,`target`,new v),l(this,`framing`,{points:[new v],view:{azimuth:45*z,elevation:31*z,zoom:1}}),l(this,`fitCenter`,new v),l(this,`fitUp`,new v),l(this,`halfHeight`,8),l(this,`fitHalf`,{width:9,height:7}),l(this,`aspect`,16/9),l(this,`custom`,null),l(this,`interacting`,!1),l(this,`idleSince`,0),l(this,`returning`,!1),l(this,`commitPending`,!1),l(this,`spherical`,new he),l(this,`motion`,!1),l(this,`motionSpeed`,1),l(this,`motionTime`,0),l(this,`motionWeight`,0),l(this,`needsRender`,!0),l(this,`onCommit`,null),l(this,`onWake`,null),l(this,`onStart`,()=>{var e;this.interacting=!0,this.motionWeight=0,this.returning=!1,this.commitPending=!1,(e=this.onWake)==null||e.call(this)}),l(this,`onEnd`,()=>{this.interacting=!1,this.custom?this.commitPending=!0:this.idleSince=performance.now()}),l(this,`onChange`,()=>{var e;this.target.copy(this.controls.target),this.needsRender=!0,(e=this.onWake)==null||e.call(this)}),this.camera=new we(-8,8,4.5,-4.5,.1,200),this.camera.name=`Camera`}get defaultView(){return this.framing.view}setFraming(e,t){this.framing=e,this.custom=t,this.interacting=!1,this.returning=!1,this.commitPending=!1,this.idleSince=0,this.fitDefault(),this.applyLimits(),this.settle()}setMotion(e,t=1){this.motionSpeed=t,e!==this.motion&&(this.motion=e,this.needsRender=!0)}setCustom(e){if(Nt(e,this.custom))return;let t=e!==null&&this.custom===null&&this.controls!==null&&(this.idleSince>0||this.returning);if(this.custom=e,this.returning=!1,this.idleSince=0,this.commitPending=!1,t){var n;this.custom=this.offset(),(n=this.onCommit)==null||n.call(this,this.custom)}else this.interacting||(e===null&&this.controls?(this.returning=!0,this.needsRender=!0):this.settle())}fitDefault(){let{view:e}=this.framing,t=Mt(e.azimuth,e.elevation).clone().negate(),n=new v().crossVectors(t,new v(0,1,0)).normalize(),r=new v().crossVectors(n,t).normalize(),i=1/0,a=-1/0,o=1/0,s=-1/0;this.framing.points.forEach(e=>{let t=e.dot(n),c=e.dot(r);i=Math.min(i,t),a=Math.max(a,t),o=Math.min(o,c),s=Math.max(s,c)});let c=(i+a)/2,l=(o+s)/2;this.fitUp.copy(r),this.fitCenter.copy(n.multiplyScalar(c)).add(r.clone().multiplyScalar(l)),this.fitHalf={width:(a-i)/2,height:(s-o)/2},this.applyFrustum()}applyFrustum(){let e=1-kt*2-At,t=Math.max(this.fitHalf.height,this.fitHalf.width/this.aspect)/e;this.halfHeight=t;let n=Math.max(0,this.fitHalf.height/e-t/this.framing.view.zoom),r=this.view(),i=this.target.clone().sub(this.base);this.base.copy(this.fitCenter).addScaledVector(this.fitUp,n*.35*2),this.place(r,this.base.clone().add(i));let a=t*At;this.camera.left=-t*this.aspect,this.camera.right=t*this.aspect,this.camera.top=t-a,this.camera.bottom=-t-a,this.camera.updateProjectionMatrix(),this.needsRender=!0}setAspect(e,t){let n=e/Math.max(1,t);Math.abs(n-this.aspect)<1e-4||(this.aspect=n,this.applyFrustum())}axes(){let e=this.framing.view.azimuth;return{right:new v(Math.cos(e),0,-Math.sin(e)),back:new v(-Math.sin(e),0,-Math.cos(e))}}restView(){let e=this.framing.view,t=this.custom;return t?{azimuth:e.azimuth+t.azimuth*z,elevation:V(e.elevation+t.elevation*z,B.minElevation,B.maxElevation),zoom:V(e.zoom*t.zoom,B.minZoom,B.maxZoom)}:e}restTarget(e=0,t=0){let n=this.custom;if(!n&&e===0&&t===0)return this.base.clone();let{right:r,back:i}=this.axes(),a=B.pan,o=V(((n==null?void 0:n.panX)??0)+e,-a,a),s=V(((n==null?void 0:n.panZ)??0)+t,-a,a);return this.base.clone().addScaledVector(r,o).addScaledVector(i,s)}settle(){let e=this.restView(),t=this.motionWeight*this.motionWeight*(3-2*this.motionWeight);if(t<=0){this.place(e,this.restTarget());return}let n=Ot(this.motionTime),r=this.framing.view.azimuth,i=B.azimuthRange,a=t*Math.min(1,this.framing.view.zoom/e.zoom);this.place({azimuth:V(e.azimuth+n.azimuth*z*t,r-i,r+i),elevation:V(e.elevation+n.elevation*z*t,B.minElevation,B.maxElevation),zoom:V(e.zoom*n.zoom**t,B.minZoom,B.maxZoom)},this.restTarget(n.panX*a,n.panZ*a))}offset(){let e=this.framing.view,t=this.view(),n=this.target.clone().sub(this.base),{right:r,back:i}=this.axes();return{azimuth:(t.azimuth-e.azimuth)/z,elevation:(t.elevation-e.elevation)/z,zoom:t.zoom/e.zoom,panX:n.dot(r),panZ:n.dot(i)}}place(e,t){var n,r;this.target.copy(t),(n=this.controls)==null||n.target.copy(t),this.camera.position.copy(t).addScaledVector(Mt(e.azimuth,e.elevation),jt),this.camera.zoom=e.zoom,this.camera.lookAt(t),this.camera.updateProjectionMatrix(),(r=this.controls)==null||r.update(),this.needsRender=!0}placeAt(e){this.place(e,this.target)}placeAtRest(){this.settle()}view(){return this.spherical.setFromVector3(this.camera.position.clone().sub(this.target)),{azimuth:this.spherical.theta,elevation:Math.PI/2-this.spherical.phi,zoom:this.camera.zoom}}attach(e){if(this.controls)return;let t=new mt(this.camera,e);e.setAttribute(`data-takes-drag`,``),t.target.copy(this.target),t.enablePan=!0,t.screenSpacePanning=!1,t.panSpeed=.8,t.enableDamping=!0,t.dampingFactor=.08,t.rotateSpeed=.55,t.zoomSpeed=.8,t.minPolarAngle=Math.PI/2-B.maxElevation,t.maxPolarAngle=Math.PI/2-B.minElevation,t.minZoom=B.minZoom,t.maxZoom=B.maxZoom,t.addEventListener(`start`,this.onStart),t.addEventListener(`end`,this.onEnd),t.addEventListener(`change`,this.onChange),this.controls=t,this.applyLimits(),t.update()}applyLimits(){this.controls&&(this.controls.minAzimuthAngle=this.framing.view.azimuth-B.azimuthRange,this.controls.maxAzimuthAngle=this.framing.view.azimuth+B.azimuthRange)}clampPan(){let e=this.controls,t=e.target.clone().sub(this.base),{right:n,back:r}=this.axes(),i=B.pan,a=t.dot(n),o=t.dot(r);if(Math.abs(a)<=i&&Math.abs(o)<=i&&Math.abs(t.y)<1e-6)return;let s=this.base.clone().addScaledVector(n,V(a,-i,i)).addScaledVector(r,V(o,-i,i));this.camera.position.add(s.clone().sub(e.target)),e.target.copy(s),this.target.copy(s)}get still(){return!this.interacting&&!this.returning&&!this.commitPending&&this.idleSince===0}get ramping(){return this.motion?this.still&&this.motionWeight<1:this.motionWeight>0}get busy(){return this.interacting||this.returning||this.commitPending||this.needsRender||this.ramping}update(e,t){let n=this.controls;if(!n){this.stepMotion(e,t);return}let r=this.framing.view;if(!this.custom&&!this.interacting&&!this.returning&&this.idleSince>0&&performance.now()-this.idleSince>B.idleReturnSeconds*1e3){let e=this.view(),t=Math.abs(e.azimuth-r.azimuth)+Math.abs(e.elevation-r.elevation)+Math.abs(e.zoom-r.zoom)+this.target.distanceTo(this.base);this.returning=t>.001,this.idleSince=0}if(this.returning){let t=this.view(),n=this.restView(),r=1-Math.exp(-e*1.6),i={azimuth:t.azimuth+(n.azimuth-t.azimuth)*r,elevation:t.elevation+(n.elevation-t.elevation)*r,zoom:t.zoom+(n.zoom-t.zoom)*r},a=this.restTarget(),o=this.target.clone().lerp(a,r),s=Math.abs(i.azimuth-n.azimuth)<2e-4&&Math.abs(i.elevation-n.elevation)<2e-4&&Math.abs(i.zoom-n.zoom)<2e-4&&o.distanceTo(a)<.002;this.place(s?n:i,s?a:o),s&&(this.returning=!1)}this.stepMotion(e,t),this.clampPan();let i=n.update();if(i&&this.target.copy(n.target),this.commitPending&&!this.interacting&&!i){var a;this.commitPending=!1,this.custom=this.offset(),(a=this.onCommit)==null||a.call(this,this.custom)}}stepMotion(e,t){if(!this.still){this.motionWeight=0;return}this.motion&&(this.motionTime+=t*this.motionSpeed);let n=this.motionWeight,r=e/Dt;this.motionWeight=this.motion?Math.min(1,n+r):Math.max(0,n-r),(n>0||this.motionWeight>0)&&(this.motionWeight!==n||this.motion&&t>0)&&this.settle()}rendered(){this.needsRender=!1}get focusDistance(){return this.camera.position.distanceTo(this.target)}depthOf(e){let t=this.target.clone().sub(this.camera.position).normalize();return e.clone().sub(this.camera.position).dot(t)}get frustumHalfHeight(){return this.halfHeight/this.camera.zoom}dispose(){var e;this.controls&&(this.controls.removeEventListener(`start`,this.onStart),this.controls.removeEventListener(`end`,this.onEnd),this.controls.removeEventListener(`change`,this.onChange),(e=this.controls.domElement)==null||e.removeAttribute(`data-takes-drag`),this.controls.dispose(),this.controls=null)}},Ft=.1,It=class{constructor(){l(this,`elapsed`,0),l(this,`delta`,0),l(this,`realDelta`,0),l(this,`paused`,!1),l(this,`timeScale`,1),l(this,`last`,-1)}tick(e){let t=this.last<0?0:Math.min(Ft,Math.max(0,(e-this.last)/1e3));this.last=e,this.realDelta=t,this.delta=this.paused?0:t*this.timeScale,this.elapsed+=this.delta}resync(){this.last=-1}},H={night:0,dusk:.45,day:1},U=(e,t,n)=>{let r=Math.min(1,Math.max(0,(n-e)/(t-e)));return r*r*(3-2*r)},Lt=e=>{let t=(e%24+24)%24;return t>=5&&t<6.5?U(5,6.5,t):t>=6.5&&t<16.5?1:t>=16.5&&t<17.5?1-(1-H.dusk)*U(16.5,17.5,t):t>=17.5&&t<18.5?H.dusk*(1-U(17.5,18.5,t)):0},Rt=(e,t)=>e===`auto`?Lt(t.getHours()+t.getMinutes()/60+t.getSeconds()/3600):H[e],zt=[[`rain`,.35],[`clear`,.3],[`fog`,.2],[`snow`,.15]],Bt=(e,t)=>{if(e!==`auto`)return e;let n=m(d(`machi-weather:${t}`),0,61);for(let[e,t]of zt){if(n<t)return e;n-=t}return`rain`},Vt=(e,t)=>({daylight:e,rain:+(t===`rain`),snow:+(t===`snow`),fog:+(t===`fog`)}),Ht=e=>({...e,wetness:e.rain>.5?1:e.fog>.5?.35:0,snowCover:+(e.snow>.5)}),W={daylight:1.6,precipitation:1.4,fog:2.2,wetUp:3,wetDown:20,snowUp:8,snowDown:12},G=(e,t,n,r)=>{let i=e+(t-e)*(1-Math.exp(-r/n));return Math.abs(i-t)<.001?t:i},Ut=(e,t,n)=>{if(n<=0)return e;let r=G(e.rain,t.rain,W.precipitation,n),i=G(e.snow,t.snow,W.precipitation,n),a=G(e.fog,t.fog,W.fog,n),o=Math.max(r,a*.35),s=G(e.wetness,o,o>e.wetness?W.wetUp:W.wetDown,n),c=G(e.snowCover,i,i>e.snowCover?W.snowUp:W.snowDown,n);return{daylight:G(e.daylight,t.daylight,W.daylight,n),rain:r,snow:i,fog:a,wetness:s,snowCover:c}},Wt=(e,t)=>e.daylight===t.daylight&&e.rain===t.rain&&e.snow===t.snow&&e.fog===t.fog&&e.wetness===t.wetness&&e.snowCover===t.snowCover,Gt=e=>{let{daylight:t}=e,n=Math.max(0,1-Math.abs(t-H.dusk)/.38),r=Math.min(1,Math.max(e.rain,e.fog,e.snow*.8)),i=1-t;return{warmth:n,overcast:r,artificial:.55+.45*U(.85,.2,t),streetLamps:U(.62,.3,t),sunIntensity:(1.35+1.65*t)*(1-.55*r*t)*(1-.25*e.fog),hemiIntensity:2.1+.35*t+.25*r*t,bloom:.12+.38*i,streaks:.55*i*i,clouds:.18+.82*r,stars:i*(1-r)*U(.35,.05,t),mist:.16*(1-.4*t)+.1*e.rain+.45*e.fog+.06*e.snow,haze:.42*e.fog+.08*e.snow}},Kt=`
uniform float uTime;
uniform sampler2D uReflection;
uniform mat4 uReflectMatrix;
uniform vec2 uPuddleOffset;
uniform float uPuddleAmount;
uniform float uRain;
uniform float uWet;
uniform vec3 uSky;
uniform float uReflectStrength;
uniform float uPuddleBias;
uniform vec2 uKickCenter;
uniform vec4 uKickAge;
uniform vec4 uKickAmp;
varying vec3 vKWorld;

float kHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float kNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(kHash(i), kHash(i + vec2(1.0, 0.0)), u.x), mix(kHash(i + vec2(0.0, 1.0)), kHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float kPuddle(vec2 p) {
    float n = kNoise(p * 0.62 + uPuddleOffset) * 0.62 + kNoise(p * 1.7 - uPuddleOffset * 1.3) * 0.38;
    float threshold = mix(0.78, 0.46, uPuddleAmount) + uPuddleBias;
    return smoothstep(threshold, threshold + 0.05, n);
}
// 一层涟漪：每格一个随机中心的扩散圆环，返回 xz 方向的法线扰动与环的亮度。
vec3 kRippleLayer(vec2 p, float scale, float t, float salt) {
    vec2 q = p * scale;
    vec2 cell = floor(q);
    vec2 center = cell + 0.22 + 0.56 * vec2(kHash(cell + salt), kHash(cell + salt + 7.13));
    float period = 0.75 + 0.9 * kHash(cell + salt + 3.31);
    float phase = fract(t / period + kHash(cell + salt + 11.7));
    float alive = step(kHash(cell + salt + floor(t / period + kHash(cell + salt + 11.7)) * 0.37), uRain);
    vec2 d = q - center;
    float dist = length(d);
    float radius = phase * 0.46;
    float band = 1.0 - smoothstep(0.0, 0.07, abs(dist - radius));
    float fade = (1.0 - phase) * alive;
    float wave = sin((dist - radius) * 48.0) * band * fade;
    return vec3(normalize(d + 1e-4) * wave, band * fade);
}
// 鼓点涟漪的一圈：从 uKickCenter 荡开、越走越宽越淡的环（按剩余寿命的平方淡），返回 xz 方向的法线扰动与环的亮度。
// 空的一圈年龄是 -1：先夹到 0，smoothstep 的两端不会倒过来。
vec3 kKick(vec2 p, float age, float amp) {
    float a = max(age, 0.0);
    vec2 d = p - uKickCenter;
    float dist = length(d);
    float radius = a * ${F.ripple.speed.toFixed(2)};
    float band = 1.0 - smoothstep(0.0, 0.18 + 0.3 * a, abs(dist - radius));
    float left = clamp(1.0 - a / ${F.ripple.life.toFixed(2)}, 0.0, 1.0);
    float fade = amp * left * left * step(0.0, age);
    float wave = sin((dist - radius) * 7.0) * band * fade;
    return vec3(normalize(d + 1e-4) * wave, band * fade);
}
// 倒影取样：湿路面不是镜子。灯和字在湿路面上拉成竖着的一道道光（倒影贴图和画面同一个朝向，竖向就是 v），
// 横向只糊一点。rough 0 是水洼（短一点、清楚一点），1 是水洼外的湿膜（长、糊）。
vec3 kReflect(vec2 uv, float rough) {
    float bias = mix(0.6, 1.8, rough);
    float reach = mix(10.0, 26.0, rough) / float(textureSize(uReflection, 0).y);
    vec3 sum = vec3(0.0);
    float total = 0.0;
    for (int i = -4; i <= 4; i++) {
        float t = float(i) / 4.0;
        float w = 1.0 - abs(t) * 0.75;
        sum += texture2D(uReflection, uv + vec2(0.0, t * reach), bias).rgb * w;
        total += w;
    }
    // 一盏灯摊成一道光以后不该暗那么多：按 0.6 倍的权重和归一，光带比平均更亮一点。
    return sum / (total * 0.6);
}
// 雨点打在路面上的闪光：约 7cm 一格，格里随机一点，每隔一阵（雨点打下来）亮一下再暗下去。
float kGlint(vec2 p, float t) {
    vec2 q = p * 14.0;
    vec2 cell = floor(q);
    float h = kHash(cell + 3.7);
    float period = 0.5 + h * 1.1;
    float beat = t / period + h * 7.0;
    float drop = floor(beat);
    vec2 center = cell + 0.2 + 0.6 * vec2(kHash(cell + drop * 0.71), kHash(cell + drop * 1.37 + 9.1));
    float d = length(q - center);
    float aa = fwidth(d) + 1e-4;
    return (1.0 - smoothstep(0.16 - aa, 0.16 + aa, d)) * (1.0 - fract(beat)) * step(0.45, h);
}
`,qt=`
// 干且没下雨时下面整段（水洼、涟漪、倒影取样、雨点闪光、鼓点涟漪）都乘成 0：直接跳过，路面照常是 outgoingLight。
if (uWet > 0.0 || uRain > 0.0) {
    vec2 kp = vKWorld.xz;
    // 干的时候没有水洼；积雪盖住水洼。
    float puddle = kPuddle(kp) * smoothstep(0.15, 0.85, uWet) * (1.0 - min(1.0, uMachiSnow * 1.5));
    vec3 ripple = kRippleLayer(kp, 2.3, uTime, 0.0) + kRippleLayer(kp, 3.9, uTime * 1.13, 19.0) * 0.7;
    // 鼓点涟漪：湿的地方才有，积雪盖住就没有。
    vec3 kick = vec3(0.0);
    if (any(greaterThan(uKickAmp, vec4(0.0)))) {
        kick = kKick(kp, uKickAge.x, uKickAmp.x) + kKick(kp, uKickAge.y, uKickAmp.y)
            + kKick(kp, uKickAge.z, uKickAmp.z) + kKick(kp, uKickAge.w, uKickAmp.w);
        kick *= smoothstep(${F.ripple.wet[0].toFixed(2)}, ${F.ripple.wet[1].toFixed(2)}, uWet) * (1.0 - min(1.0, uMachiSnow * 1.5));
    }
    vec4 rc = uReflectMatrix * vec4(vKWorld, 1.0);
    // 路面不平：一层低频的扰动让倒影的轮廓弯一弯，水洼里弯得少。
    vec2 wobble = vec2(kNoise(kp * 2.7 + 3.1), kNoise(kp * 2.7 - 11.4)) - 0.5;
    vec2 ruv = rc.xy / rc.w + ripple.xy * mix(0.004, 0.018, puddle) + wobble * mix(0.012, 0.005, puddle) + kick.xy * mix(0.09, 0.15, puddle);
    vec3 reflection = kReflect(ruv, 1.0 - puddle);
    // 灯底下才闪：按这一点受的直射光（含高光）亮度。
    float lit = dot(reflectedLight.directDiffuse, vec3(0.299, 0.587, 0.114));
    float glint = kGlint(kp, uTime) * uRain * smoothstep(0.03, 0.4, lit) * (1.0 - min(1.0, uMachiSnow * 1.5));
    // 水洼：压暗、映天空、映倒影；水洼外：一层湿膜，整片都映得出灯（拉长、糊开）。
    vec3 wet = outgoingLight * mix(1.0, 0.62, uWet) + reflection * uReflectStrength * 0.7 * uWet;
    vec3 pool = outgoingLight * 0.36 + uSky * 0.16 + reflection * uReflectStrength * 1.35 + ripple.z * uSky * 0.6;
    outgoingLight = mix(wet, pool, puddle) + glint * (vec3(lit) * 3.0 + reflection);
    outgoingLight += kick.z * (reflection * uReflectStrength * 3.6 + uSky * 2.4 + 0.24) * mix(0.6, 1.0, puddle);
}
`,Jt=.75,Yt=class{constructor(e,t,n){l(this,`blend`,void 0),l(this,`snow`,void 0),l(this,`uniforms`,{uTime:{value:0},uReflection:{value:null},uReflectMatrix:{value:new ie},uPuddleOffset:{value:new C},uPuddleAmount:{value:.6},uRain:{value:.75},uWet:{value:1},uSky:{value:new E},uReflectStrength:{value:Jt},uKickCenter:{value:new C},uKickAge:{value:new A(-1,-1,-1,-1)},uKickAmp:{value:new A}}),l(this,`asphalt`,void 0),l(this,`concrete`,void 0),l(this,`gradient`,void 0),this.blend=t,this.snow=n,this.gradient=e.gradient,this.asphalt=e.track(this.create(`asphalt`,0)),this.concrete=e.track(this.create(`concrete`,.08))}create(e,t){let n=new re({color:this.blend.get(e),gradientMap:this.gradient});return n.name=`machi:wet:${e}`,n.onBeforeCompile=e=>{Ye(e,this.snow),Ie(e,this.snow,Je.ground),Object.assign(e.uniforms,this.uniforms,{uPuddleBias:{value:t}}),e.vertexShader=e.vertexShader.replace(`#include <common>`,`#include <common>
varying vec3 vKWorld;`).replace(`#include <worldpos_vertex>`,`#include <worldpos_vertex>
vKWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;`),e.fragmentShader=e.fragmentShader.replace(`#include <common>`,`#include <common>\n${Kt}`).replace(`#include <opaque_fragment>`,`${qt}\n#include <opaque_fragment>`)},n.customProgramCacheKey=()=>`machi-wet-${t}`,n}setKicks(e,t,n){this.uniforms.uKickCenter.value.set(e,t),this.uniforms.uKickAge.value.set(n[0],n[2],n[4],n[6]),this.uniforms.uKickAmp.value.set(n[1],n[3],n[5],n[7])}setReflections(e){this.uniforms.uReflectStrength.value=e?Jt:0}syncColors(){this.asphalt.color.copy(this.blend.get(`asphalt`)),this.concrete.color.copy(this.blend.get(`concrete`)),this.uniforms.uSky.value.copy(this.blend.get(`skyBottom`))}},Xt={name:`CopyShader`,uniforms:{tDiffuse:{value:null},opacity:{value:1}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform float opacity;

		uniform sampler2D tDiffuse;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );
			gl_FragColor = opacity * texel;


		}`},K=class{constructor(){this.isPass=!0,this.enabled=!0,this.needsSwap=!0,this.clear=!1,this.renderToScreen=!1}setSize(){}render(){console.error(`THREE.Pass: .render() must be implemented in derived pass.`)}dispose(){}},Zt=new we(-1,1,1,-1,0,1),Qt=new class extends me{constructor(){super(),this.setAttribute(`position`,new De([-1,3,0,-1,-1,0,3,-1,0],3)),this.setAttribute(`uv`,new De([0,2,0,0,2,0],2))}},q=class{constructor(e){this._mesh=new oe(Qt,e)}dispose(){this._mesh.geometry.dispose()}render(e){e.render(this._mesh,Zt)}get material(){return this._mesh.material}set material(e){this._mesh.material=e}},$t=class extends K{constructor(e,t=`tDiffuse`){super(),this.textureID=t,this.uniforms=null,this.material=null,e instanceof k?(this.uniforms=e.uniforms,this.material=e):e&&(this.uniforms=j.clone(e.uniforms),this.material=new k({name:e.name===void 0?`unspecified`:e.name,defines:Object.assign({},e.defines),uniforms:this.uniforms,vertexShader:e.vertexShader,fragmentShader:e.fragmentShader})),this._fsQuad=new q(this.material)}render(e,t,n){this.uniforms[this.textureID]&&(this.uniforms[this.textureID].value=n.texture),this._fsQuad.material=this.material,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(e.autoClearColor,e.autoClearDepth,e.autoClearStencil),this._fsQuad.render(e))}dispose(){this.material.dispose(),this._fsQuad.dispose()}},en=class extends K{constructor(e,t){super(),this.scene=e,this.camera=t,this.clear=!0,this.needsSwap=!1,this.inverse=!1}render(e,t,n){let r=e.getContext(),i=e.state;i.buffers.color.setMask(!1),i.buffers.depth.setMask(!1),i.buffers.color.setLocked(!0),i.buffers.depth.setLocked(!0);let a,o;this.inverse?(a=0,o=1):(a=1,o=0),i.buffers.stencil.setTest(!0),i.buffers.stencil.setOp(r.REPLACE,r.REPLACE,r.REPLACE),i.buffers.stencil.setFunc(r.ALWAYS,a,4294967295),i.buffers.stencil.setClear(o),i.buffers.stencil.setLocked(!0),e.setRenderTarget(n),this.clear&&e.clear(),e.render(this.scene,this.camera),e.setRenderTarget(t),this.clear&&e.clear(),e.render(this.scene,this.camera),i.buffers.color.setLocked(!1),i.buffers.depth.setLocked(!1),i.buffers.color.setMask(!0),i.buffers.depth.setMask(!0),i.buffers.stencil.setLocked(!1),i.buffers.stencil.setFunc(r.EQUAL,1,4294967295),i.buffers.stencil.setOp(r.KEEP,r.KEEP,r.KEEP),i.buffers.stencil.setLocked(!0)}},tn=class extends K{constructor(){super(),this.needsSwap=!1}render(e){e.state.buffers.stencil.setLocked(!1),e.state.buffers.stencil.setTest(!1)}},nn=class{constructor(e,t){if(this.renderer=e,this._pixelRatio=e.getPixelRatio(),t===void 0){let n=e.getSize(new C);this._width=n.width,this._height=n.height,t=new w(this._width*this._pixelRatio,this._height*this._pixelRatio,{type:y}),t.texture.name=`EffectComposer.rt1`}else this._width=t.width,this._height=t.height;this.renderTarget1=t,this.renderTarget2=t.clone(),this.renderTarget2.texture.name=`EffectComposer.rt2`,this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2,this.renderToScreen=!0,this.passes=[],this.copyPass=new $t(Xt),this.copyPass.material.blending=0,this.timer=new ge}swapBuffers(){let e=this.readBuffer;this.readBuffer=this.writeBuffer,this.writeBuffer=e}addPass(e){this.passes.push(e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}insertPass(e,t){this.passes.splice(t,0,e),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}removePass(e){let t=this.passes.indexOf(e);t!==-1&&this.passes.splice(t,1)}isLastEnabledPass(e){for(let t=e+1;t<this.passes.length;t++)if(this.passes[t].enabled)return!1;return!0}render(e){this.timer.update(),e===void 0&&(e=this.timer.getDelta());let t=this.renderer.getRenderTarget(),n=!1;for(let t=0,r=this.passes.length;t<r;t++){let r=this.passes[t];if(r.enabled!==!1){if(r.renderToScreen=this.renderToScreen&&this.isLastEnabledPass(t),r.render(this.renderer,this.writeBuffer,this.readBuffer,e,n),r.needsSwap){if(n){let t=this.renderer.getContext(),n=this.renderer.state.buffers.stencil;n.setFunc(t.NOTEQUAL,1,4294967295),this.copyPass.render(this.renderer,this.writeBuffer,this.readBuffer,e),n.setFunc(t.EQUAL,1,4294967295)}this.swapBuffers()}en!==void 0&&(r instanceof en?n=!0:r instanceof tn&&(n=!1))}}this.renderer.setRenderTarget(t)}reset(e){if(e===void 0){let t=this.renderer.getSize(new C);this._pixelRatio=this.renderer.getPixelRatio(),this._width=t.width,this._height=t.height,e=this.renderTarget1.clone(),e.setSize(this._width*this._pixelRatio,this._height*this._pixelRatio)}this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.renderTarget1=e,this.renderTarget2=e.clone(),this.writeBuffer=this.renderTarget1,this.readBuffer=this.renderTarget2}setSize(e,t){this._width=e,this._height=t;let n=this._width*this._pixelRatio,r=this._height*this._pixelRatio;this.renderTarget1.setSize(n,r),this.renderTarget2.setSize(n,r);for(let e=0;e<this.passes.length;e++)this.passes[e].setSize(n,r)}setPixelRatio(e){this._pixelRatio=e,this.setSize(this._width,this._height)}dispose(){this.renderTarget1.dispose(),this.renderTarget2.dispose(),this.copyPass.dispose()}},rn={name:`FXAAShader`,uniforms:{tDiffuse:{value:null},resolution:{value:new C(1/1024,1/512)}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;
			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec2 resolution;
		varying vec2 vUv;

		#define EDGE_STEP_COUNT 6
		#define EDGE_GUESS 8.0
		#define EDGE_STEPS 1.0, 1.5, 2.0, 2.0, 2.0, 4.0
		const float edgeSteps[EDGE_STEP_COUNT] = float[EDGE_STEP_COUNT]( EDGE_STEPS );

		float _ContrastThreshold = 0.0312;
		float _RelativeThreshold = 0.063;
		float _SubpixelBlending = 1.0;

		vec4 Sample( sampler2D  tex2D, vec2 uv ) {

			return texture( tex2D, uv );

		}

		float SampleLuminance( sampler2D tex2D, vec2 uv ) {

			return dot( Sample( tex2D, uv ).rgb, vec3( 0.3, 0.59, 0.11 ) );

		}

		float SampleLuminance( sampler2D tex2D, vec2 texSize, vec2 uv, float uOffset, float vOffset ) {

			uv += texSize * vec2(uOffset, vOffset);
			return SampleLuminance(tex2D, uv);

		}

		struct LuminanceData {

			float m, n, e, s, w;
			float ne, nw, se, sw;
			float highest, lowest, contrast;

		};

		LuminanceData SampleLuminanceNeighborhood( sampler2D tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData l;
			l.m = SampleLuminance( tex2D, uv );
			l.n = SampleLuminance( tex2D, texSize, uv,  0.0,  1.0 );
			l.e = SampleLuminance( tex2D, texSize, uv,  1.0,  0.0 );
			l.s = SampleLuminance( tex2D, texSize, uv,  0.0, -1.0 );
			l.w = SampleLuminance( tex2D, texSize, uv, -1.0,  0.0 );

			l.ne = SampleLuminance( tex2D, texSize, uv,  1.0,  1.0 );
			l.nw = SampleLuminance( tex2D, texSize, uv, -1.0,  1.0 );
			l.se = SampleLuminance( tex2D, texSize, uv,  1.0, -1.0 );
			l.sw = SampleLuminance( tex2D, texSize, uv, -1.0, -1.0 );

			l.highest = max( max( max( max( l.n, l.e ), l.s ), l.w ), l.m );
			l.lowest = min( min( min( min( l.n, l.e ), l.s ), l.w ), l.m );
			l.contrast = l.highest - l.lowest;
			return l;

		}

		bool ShouldSkipPixel( LuminanceData l ) {

			float threshold = max( _ContrastThreshold, _RelativeThreshold * l.highest );
			return l.contrast < threshold;

		}

		float DeterminePixelBlendFactor( LuminanceData l ) {

			float f = 2.0 * ( l.n + l.e + l.s + l.w );
			f += l.ne + l.nw + l.se + l.sw;
			f *= 1.0 / 12.0;
			f = abs( f - l.m );
			f = clamp( f / l.contrast, 0.0, 1.0 );

			float blendFactor = smoothstep( 0.0, 1.0, f );
			return blendFactor * blendFactor * _SubpixelBlending;

		}

		struct EdgeData {

			bool isHorizontal;
			float pixelStep;
			float oppositeLuminance, gradient;

		};

		EdgeData DetermineEdge( vec2 texSize, LuminanceData l ) {

			EdgeData e;
			float horizontal =
				abs( l.n + l.s - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.se - 2.0 * l.e ) +
				abs( l.nw + l.sw - 2.0 * l.w );
			float vertical =
				abs( l.e + l.w - 2.0 * l.m ) * 2.0 +
				abs( l.ne + l.nw - 2.0 * l.n ) +
				abs( l.se + l.sw - 2.0 * l.s );
			e.isHorizontal = horizontal >= vertical;

			float pLuminance = e.isHorizontal ? l.n : l.e;
			float nLuminance = e.isHorizontal ? l.s : l.w;
			float pGradient = abs( pLuminance - l.m );
			float nGradient = abs( nLuminance - l.m );

			e.pixelStep = e.isHorizontal ? texSize.y : texSize.x;

			if (pGradient < nGradient) {

				e.pixelStep = -e.pixelStep;
				e.oppositeLuminance = nLuminance;
				e.gradient = nGradient;

			} else {

				e.oppositeLuminance = pLuminance;
				e.gradient = pGradient;

			}

			return e;

		}

		float DetermineEdgeBlendFactor( sampler2D  tex2D, vec2 texSize, LuminanceData l, EdgeData e, vec2 uv ) {

			vec2 uvEdge = uv;
			vec2 edgeStep;
			if (e.isHorizontal) {

				uvEdge.y += e.pixelStep * 0.5;
				edgeStep = vec2( texSize.x, 0.0 );

			} else {

				uvEdge.x += e.pixelStep * 0.5;
				edgeStep = vec2( 0.0, texSize.y );

			}

			float edgeLuminance = ( l.m + e.oppositeLuminance ) * 0.5;
			float gradientThreshold = e.gradient * 0.25;

			vec2 puv = uvEdge + edgeStep * edgeSteps[0];
			float pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
			bool pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && !pAtEnd; i++ ) {

				puv += edgeStep * edgeSteps[i];
				pLuminanceDelta = SampleLuminance( tex2D, puv ) - edgeLuminance;
				pAtEnd = abs( pLuminanceDelta ) >= gradientThreshold;

			}

			if ( !pAtEnd ) {

				puv += edgeStep * EDGE_GUESS;

			}

			vec2 nuv = uvEdge - edgeStep * edgeSteps[0];
			float nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
			bool nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			for ( int i = 1; i < EDGE_STEP_COUNT && !nAtEnd; i++ ) {

				nuv -= edgeStep * edgeSteps[i];
				nLuminanceDelta = SampleLuminance( tex2D, nuv ) - edgeLuminance;
				nAtEnd = abs( nLuminanceDelta ) >= gradientThreshold;

			}

			if ( !nAtEnd ) {

				nuv -= edgeStep * EDGE_GUESS;

			}

			float pDistance, nDistance;
			if ( e.isHorizontal ) {

				pDistance = puv.x - uv.x;
				nDistance = uv.x - nuv.x;

			} else {

				pDistance = puv.y - uv.y;
				nDistance = uv.y - nuv.y;

			}

			float shortestDistance;
			bool deltaSign;
			if ( pDistance <= nDistance ) {

				shortestDistance = pDistance;
				deltaSign = pLuminanceDelta >= 0.0;

			} else {

				shortestDistance = nDistance;
				deltaSign = nLuminanceDelta >= 0.0;

			}

			if ( deltaSign == ( l.m - edgeLuminance >= 0.0 ) ) {

				return 0.0;

			}

			return 0.5 - shortestDistance / ( pDistance + nDistance );

		}

		vec4 ApplyFXAA( sampler2D  tex2D, vec2 texSize, vec2 uv ) {

			LuminanceData luminance = SampleLuminanceNeighborhood( tex2D, texSize, uv );
			if ( ShouldSkipPixel( luminance ) ) {

				return Sample( tex2D, uv );

			}

			float pixelBlend = DeterminePixelBlendFactor( luminance );
			EdgeData edge = DetermineEdge( texSize, luminance );
			float edgeBlend = DetermineEdgeBlendFactor( tex2D, texSize, luminance, edge, uv );
			float finalBlend = max( pixelBlend, edgeBlend );

			if (edge.isHorizontal) {

				uv.y += edge.pixelStep * finalBlend;

			} else {

				uv.x += edge.pixelStep * finalBlend;

			}

			return Sample( tex2D, uv );

		}

		void main() {

			gl_FragColor = ApplyFXAA( tDiffuse, resolution.xy, vUv );

		}`},an=class extends $t{constructor(){super(rn)}setSize(e,t){this.material.uniforms.resolution.value.set(1/e,1/t)}},on={name:`SMAAEdgesShader`,defines:{SMAA_THRESHOLD:`0.1`},uniforms:{tDiffuse:{value:null},resolution:{value:new C(1/1024,1/512)}},vertexShader:`

		uniform vec2 resolution;

		varying vec2 vUv;
		varying vec4 vOffset[ 3 ];

		void SMAAEdgeDetectionVS( vec2 texcoord ) {
			vOffset[ 0 ] = texcoord.xyxy + resolution.xyxy * vec4( -1.0, 0.0, 0.0,  1.0 ); // WebGL port note: Changed sign in W component
			vOffset[ 1 ] = texcoord.xyxy + resolution.xyxy * vec4(  1.0, 0.0, 0.0, -1.0 ); // WebGL port note: Changed sign in W component
			vOffset[ 2 ] = texcoord.xyxy + resolution.xyxy * vec4( -2.0, 0.0, 0.0,  2.0 ); // WebGL port note: Changed sign in W component
		}

		void main() {

			vUv = uv;

			SMAAEdgeDetectionVS( vUv );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;

		varying vec2 vUv;
		varying vec4 vOffset[ 3 ];

		vec4 SMAAColorEdgeDetectionPS( vec2 texcoord, vec4 offset[3], sampler2D colorTex ) {
			vec2 threshold = vec2( SMAA_THRESHOLD, SMAA_THRESHOLD );

			// Calculate color deltas:
			vec4 delta;
			vec3 C = texture2D( colorTex, texcoord ).rgb;

			vec3 Cleft = texture2D( colorTex, offset[0].xy ).rgb;
			vec3 t = abs( C - Cleft );
			delta.x = max( max( t.r, t.g ), t.b );

			vec3 Ctop = texture2D( colorTex, offset[0].zw ).rgb;
			t = abs( C - Ctop );
			delta.y = max( max( t.r, t.g ), t.b );

			// We do the usual threshold:
			vec2 edges = step( threshold, delta.xy );

			// Then discard if there is no edge:
			if ( dot( edges, vec2( 1.0, 1.0 ) ) == 0.0 )
				discard;

			// Calculate right and bottom deltas:
			vec3 Cright = texture2D( colorTex, offset[1].xy ).rgb;
			t = abs( C - Cright );
			delta.z = max( max( t.r, t.g ), t.b );

			vec3 Cbottom  = texture2D( colorTex, offset[1].zw ).rgb;
			t = abs( C - Cbottom );
			delta.w = max( max( t.r, t.g ), t.b );

			// Calculate the maximum delta in the direct neighborhood:
			float maxDelta = max( max( max( delta.x, delta.y ), delta.z ), delta.w );

			// Calculate left-left and top-top deltas:
			vec3 Cleftleft  = texture2D( colorTex, offset[2].xy ).rgb;
			t = abs( C - Cleftleft );
			delta.z = max( max( t.r, t.g ), t.b );

			vec3 Ctoptop = texture2D( colorTex, offset[2].zw ).rgb;
			t = abs( C - Ctoptop );
			delta.w = max( max( t.r, t.g ), t.b );

			// Calculate the final maximum delta:
			maxDelta = max( max( maxDelta, delta.z ), delta.w );

			// Local contrast adaptation in action:
			edges.xy *= step( 0.5 * maxDelta, delta.xy );

			return vec4( edges, 0.0, 0.0 );
		}

		void main() {

			gl_FragColor = SMAAColorEdgeDetectionPS( vUv, vOffset, tDiffuse );

		}`},sn={name:`SMAAWeightsShader`,defines:{SMAA_MAX_SEARCH_STEPS:`8`,SMAA_AREATEX_MAX_DISTANCE:`16`,SMAA_AREATEX_PIXEL_SIZE:`( 1.0 / vec2( 160.0, 560.0 ) )`,SMAA_AREATEX_SUBTEX_SIZE:`( 1.0 / 7.0 )`},uniforms:{tDiffuse:{value:null},tArea:{value:null},tSearch:{value:null},resolution:{value:new C(1/1024,1/512)}},vertexShader:`

		uniform vec2 resolution;

		varying vec2 vUv;
		varying vec4 vOffset[ 3 ];
		varying vec2 vPixcoord;

		void SMAABlendingWeightCalculationVS( vec2 texcoord ) {
			vPixcoord = texcoord / resolution;

			// We will use these offsets for the searches later on (see @PSEUDO_GATHER4):
			vOffset[ 0 ] = texcoord.xyxy + resolution.xyxy * vec4( -0.25, 0.125, 1.25, 0.125 ); // WebGL port note: Changed sign in Y and W components
			vOffset[ 1 ] = texcoord.xyxy + resolution.xyxy * vec4( -0.125, 0.25, -0.125, -1.25 ); // WebGL port note: Changed sign in Y and W components

			// And these for the searches, they indicate the ends of the loops:
			vOffset[ 2 ] = vec4( vOffset[ 0 ].xz, vOffset[ 1 ].yw ) + vec4( -2.0, 2.0, -2.0, 2.0 ) * resolution.xxyy * float( SMAA_MAX_SEARCH_STEPS );

		}

		void main() {

			vUv = uv;

			SMAABlendingWeightCalculationVS( vUv );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		#define SMAASampleLevelZeroOffset( tex, coord, offset ) texture2D( tex, coord + float( offset ) * resolution, 0.0 )

		uniform sampler2D tDiffuse;
		uniform sampler2D tArea;
		uniform sampler2D tSearch;
		uniform vec2 resolution;

		varying vec2 vUv;
		varying vec4 vOffset[3];
		varying vec2 vPixcoord;

		#if __VERSION__ == 100
		vec2 round( vec2 x ) {
			return sign( x ) * floor( abs( x ) + 0.5 );
		}
		#endif

		float SMAASearchLength( sampler2D searchTex, vec2 e, float bias, float scale ) {
			// Not required if searchTex accesses are set to point:
			// float2 SEARCH_TEX_PIXEL_SIZE = 1.0 / float2(66.0, 33.0);
			// e = float2(bias, 0.0) + 0.5 * SEARCH_TEX_PIXEL_SIZE +
			//     e * float2(scale, 1.0) * float2(64.0, 32.0) * SEARCH_TEX_PIXEL_SIZE;
			e.r = bias + e.r * scale;
			return 255.0 * texture2D( searchTex, e, 0.0 ).r;
		}

		float SMAASearchXLeft( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
			/**
				* @PSEUDO_GATHER4
				* This texcoord has been offset by (-0.25, -0.125) in the vertex shader to
				* sample between edge, thus fetching four edges in a row.
				* Sampling with different offsets in each direction allows to disambiguate
				* which edges are active from the four fetched ones.
				*/
			vec2 e = vec2( 0.0, 1.0 );

			for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { // WebGL port note: Changed while to for
				e = texture2D( edgesTex, texcoord, 0.0 ).rg;
				texcoord -= vec2( 2.0, 0.0 ) * resolution;
				if ( ! ( texcoord.x > end && e.g > 0.8281 && e.r == 0.0 ) ) break;
			}

			// We correct the previous (-0.25, -0.125) offset we applied:
			texcoord.x += 0.25 * resolution.x;

			// The searches are bias by 1, so adjust the coords accordingly:
			texcoord.x += resolution.x;

			// Disambiguate the length added by the last step:
			texcoord.x += 2.0 * resolution.x; // Undo last step
			texcoord.x -= resolution.x * SMAASearchLength(searchTex, e, 0.0, 0.5);

			return texcoord.x;
		}

		float SMAASearchXRight( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
			vec2 e = vec2( 0.0, 1.0 );

			for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { // WebGL port note: Changed while to for
				e = texture2D( edgesTex, texcoord, 0.0 ).rg;
				texcoord += vec2( 2.0, 0.0 ) * resolution;
				if ( ! ( texcoord.x < end && e.g > 0.8281 && e.r == 0.0 ) ) break;
			}

			texcoord.x -= 0.25 * resolution.x;
			texcoord.x -= resolution.x;
			texcoord.x -= 2.0 * resolution.x;
			texcoord.x += resolution.x * SMAASearchLength( searchTex, e, 0.5, 0.5 );

			return texcoord.x;
		}

		float SMAASearchYUp( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
			vec2 e = vec2( 1.0, 0.0 );

			for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { // WebGL port note: Changed while to for
				e = texture2D( edgesTex, texcoord, 0.0 ).rg;
				texcoord += vec2( 0.0, 2.0 ) * resolution; // WebGL port note: Changed sign
				if ( ! ( texcoord.y > end && e.r > 0.8281 && e.g == 0.0 ) ) break;
			}

			texcoord.y -= 0.25 * resolution.y; // WebGL port note: Changed sign
			texcoord.y -= resolution.y; // WebGL port note: Changed sign
			texcoord.y -= 2.0 * resolution.y; // WebGL port note: Changed sign
			texcoord.y += resolution.y * SMAASearchLength( searchTex, e.gr, 0.0, 0.5 ); // WebGL port note: Changed sign

			return texcoord.y;
		}

		float SMAASearchYDown( sampler2D edgesTex, sampler2D searchTex, vec2 texcoord, float end ) {
			vec2 e = vec2( 1.0, 0.0 );

			for ( int i = 0; i < SMAA_MAX_SEARCH_STEPS; i ++ ) { // WebGL port note: Changed while to for
				e = texture2D( edgesTex, texcoord, 0.0 ).rg;
				texcoord -= vec2( 0.0, 2.0 ) * resolution; // WebGL port note: Changed sign
				if ( ! ( texcoord.y < end && e.r > 0.8281 && e.g == 0.0 ) ) break;
			}

			texcoord.y += 0.25 * resolution.y; // WebGL port note: Changed sign
			texcoord.y += resolution.y; // WebGL port note: Changed sign
			texcoord.y += 2.0 * resolution.y; // WebGL port note: Changed sign
			texcoord.y -= resolution.y * SMAASearchLength( searchTex, e.gr, 0.5, 0.5 ); // WebGL port note: Changed sign

			return texcoord.y;
		}

		vec2 SMAAArea( sampler2D areaTex, vec2 dist, float e1, float e2, float offset ) {
			// Rounding prevents precision errors of bilinear filtering:
			vec2 texcoord = float( SMAA_AREATEX_MAX_DISTANCE ) * round( 4.0 * vec2( e1, e2 ) ) + dist;

			// We do a scale and bias for mapping to texel space:
			texcoord = SMAA_AREATEX_PIXEL_SIZE * texcoord + ( 0.5 * SMAA_AREATEX_PIXEL_SIZE );

			// Move to proper place, according to the subpixel offset:
			texcoord.y += SMAA_AREATEX_SUBTEX_SIZE * offset;

			return texture2D( areaTex, texcoord, 0.0 ).rg;
		}

		vec4 SMAABlendingWeightCalculationPS( vec2 texcoord, vec2 pixcoord, vec4 offset[ 3 ], sampler2D edgesTex, sampler2D areaTex, sampler2D searchTex, ivec4 subsampleIndices ) {
			vec4 weights = vec4( 0.0, 0.0, 0.0, 0.0 );

			vec2 e = texture2D( edgesTex, texcoord ).rg;

			if ( e.g > 0.0 ) { // Edge at north
				vec2 d;

				// Find the distance to the left:
				vec2 coords;
				coords.x = SMAASearchXLeft( edgesTex, searchTex, offset[ 0 ].xy, offset[ 2 ].x );
				coords.y = offset[ 1 ].y; // offset[1].y = texcoord.y - 0.25 * resolution.y (@CROSSING_OFFSET)
				d.x = coords.x;

				// Now fetch the left crossing edges, two at a time using bilinear
				// filtering. Sampling at -0.25 (see @CROSSING_OFFSET) enables to
				// discern what value each edge has:
				float e1 = texture2D( edgesTex, coords, 0.0 ).r;

				// Find the distance to the right:
				coords.x = SMAASearchXRight( edgesTex, searchTex, offset[ 0 ].zw, offset[ 2 ].y );
				d.y = coords.x;

				// We want the distances to be in pixel units (doing this here allow to
				// better interleave arithmetic and memory accesses):
				d = d / resolution.x - pixcoord.x;

				// SMAAArea below needs a sqrt, as the areas texture is compressed
				// quadratically:
				vec2 sqrt_d = sqrt( abs( d ) );

				// Fetch the right crossing edges:
				coords.y -= 1.0 * resolution.y; // WebGL port note: Added
				float e2 = SMAASampleLevelZeroOffset( edgesTex, coords, ivec2( 1, 0 ) ).r;

				// Ok, we know how this pattern looks like, now it is time for getting
				// the actual area:
				weights.rg = SMAAArea( areaTex, sqrt_d, e1, e2, float( subsampleIndices.y ) );
			}

			if ( e.r > 0.0 ) { // Edge at west
				vec2 d;

				// Find the distance to the top:
				vec2 coords;

				coords.y = SMAASearchYUp( edgesTex, searchTex, offset[ 1 ].xy, offset[ 2 ].z );
				coords.x = offset[ 0 ].x; // offset[1].x = texcoord.x - 0.25 * resolution.x;
				d.x = coords.y;

				// Fetch the top crossing edges:
				float e1 = texture2D( edgesTex, coords, 0.0 ).g;

				// Find the distance to the bottom:
				coords.y = SMAASearchYDown( edgesTex, searchTex, offset[ 1 ].zw, offset[ 2 ].w );
				d.y = coords.y;

				// We want the distances to be in pixel units:
				d = d / resolution.y - pixcoord.y;

				// SMAAArea below needs a sqrt, as the areas texture is compressed
				// quadratically:
				vec2 sqrt_d = sqrt( abs( d ) );

				// Fetch the bottom crossing edges:
				coords.y -= 1.0 * resolution.y; // WebGL port note: Added
				float e2 = SMAASampleLevelZeroOffset( edgesTex, coords, ivec2( 0, 1 ) ).g;

				// Get the area for this direction:
				weights.ba = SMAAArea( areaTex, sqrt_d, e1, e2, float( subsampleIndices.x ) );
			}

			return weights;
		}

		void main() {

			gl_FragColor = SMAABlendingWeightCalculationPS( vUv, vPixcoord, vOffset, tDiffuse, tArea, tSearch, ivec4( 0.0 ) );

		}`},cn={name:`SMAABlendShader`,uniforms:{tDiffuse:{value:null},tColor:{value:null},resolution:{value:new C(1/1024,1/512)}},vertexShader:`

		uniform vec2 resolution;

		varying vec2 vUv;
		varying vec4 vOffset[ 2 ];

		void SMAANeighborhoodBlendingVS( vec2 texcoord ) {
			vOffset[ 0 ] = texcoord.xyxy + resolution.xyxy * vec4( -1.0, 0.0, 0.0, 1.0 ); // WebGL port note: Changed sign in W component
			vOffset[ 1 ] = texcoord.xyxy + resolution.xyxy * vec4( 1.0, 0.0, 0.0, -1.0 ); // WebGL port note: Changed sign in W component
		}

		void main() {

			vUv = uv;

			SMAANeighborhoodBlendingVS( vUv );

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform sampler2D tColor;
		uniform vec2 resolution;

		varying vec2 vUv;
		varying vec4 vOffset[ 2 ];

		vec4 SMAANeighborhoodBlendingPS( vec2 texcoord, vec4 offset[ 2 ], sampler2D colorTex, sampler2D blendTex ) {
			// Fetch the blending weights for current pixel:
			vec4 a;
			a.xz = texture2D( blendTex, texcoord ).xz;
			a.y = texture2D( blendTex, offset[ 1 ].zw ).g;
			a.w = texture2D( blendTex, offset[ 1 ].xy ).a;

			// Is there any blending weight with a value greater than 0.0?
			if ( dot(a, vec4( 1.0, 1.0, 1.0, 1.0 )) < 1e-5 ) {
				return texture2D( colorTex, texcoord, 0.0 );
			} else {
				// Up to 4 lines can be crossing a pixel (one through each edge). We
				// favor blending by choosing the line with the maximum weight for each
				// direction:
				vec2 offset;
				offset.x = a.a > a.b ? a.a : -a.b; // left vs. right
				offset.y = a.g > a.r ? -a.g : a.r; // top vs. bottom // WebGL port note: Changed signs

				// Then we go in the direction that has the maximum weight:
				if ( abs( offset.x ) > abs( offset.y )) { // horizontal vs. vertical
					offset.y = 0.0;
				} else {
					offset.x = 0.0;
				}

				// Fetch the opposite color and lerp by hand:
				vec4 C = texture2D( colorTex, texcoord, 0.0 );
				texcoord += sign( offset ) * resolution;
				vec4 Cop = texture2D( colorTex, texcoord, 0.0 );
				float s = abs( offset.x ) > abs( offset.y ) ? abs( offset.x ) : abs( offset.y );

				// WebGL port note: Added gamma correction
				C.xyz = pow(C.xyz, vec3(2.2));
				Cop.xyz = pow(Cop.xyz, vec3(2.2));
				vec4 mixed = mix(C, Cop, s);
				mixed.xyz = pow(mixed.xyz, vec3(1.0 / 2.2));

				return mixed;
			}
		}

		void main() {

			gl_FragColor = SMAANeighborhoodBlendingPS( vUv, vOffset, tColor, tDiffuse );

		}`},ln=class extends K{constructor(){super(),this._edgesRT=new w(1,1,{depthBuffer:!1,type:y}),this._edgesRT.texture.name=`SMAAPass.edges`,this._weightsRT=new w(1,1,{depthBuffer:!1,type:y}),this._weightsRT.texture.name=`SMAAPass.weights`;let e=this,t=new Image;t.src=this._getAreaTexture(),t.onload=function(){e._areaTexture.needsUpdate=!0},this._areaTexture=new ve,this._areaTexture.name=`SMAAPass.area`,this._areaTexture.image=t,this._areaTexture.minFilter=b,this._areaTexture.generateMipmaps=!1,this._areaTexture.flipY=!1;let n=new Image;n.src=this._getSearchTexture(),n.onload=function(){e._searchTexture.needsUpdate=!0},this._searchTexture=new ve,this._searchTexture.name=`SMAAPass.search`,this._searchTexture.image=n,this._searchTexture.magFilter=x,this._searchTexture.minFilter=x,this._searchTexture.generateMipmaps=!1,this._searchTexture.flipY=!1,this._uniformsEdges=j.clone(on.uniforms),this._materialEdges=new k({defines:Object.assign({},on.defines),uniforms:this._uniformsEdges,vertexShader:on.vertexShader,fragmentShader:on.fragmentShader}),this._uniformsWeights=j.clone(sn.uniforms),this._uniformsWeights.tDiffuse.value=this._edgesRT.texture,this._uniformsWeights.tArea.value=this._areaTexture,this._uniformsWeights.tSearch.value=this._searchTexture,this._materialWeights=new k({defines:Object.assign({},sn.defines),uniforms:this._uniformsWeights,vertexShader:sn.vertexShader,fragmentShader:sn.fragmentShader}),this._uniformsBlend=j.clone(cn.uniforms),this._uniformsBlend.tDiffuse.value=this._weightsRT.texture,this._materialBlend=new k({uniforms:this._uniformsBlend,vertexShader:cn.vertexShader,fragmentShader:cn.fragmentShader}),this._fsQuad=new q(null)}render(e,t,n){this._uniformsEdges.tDiffuse.value=n.texture,this._fsQuad.material=this._materialEdges,e.setRenderTarget(this._edgesRT),this.clear&&e.clear(),this._fsQuad.render(e),this._fsQuad.material=this._materialWeights,e.setRenderTarget(this._weightsRT),this.clear&&e.clear(),this._fsQuad.render(e),this._uniformsBlend.tColor.value=n.texture,this._fsQuad.material=this._materialBlend,this.renderToScreen?(e.setRenderTarget(null),this._fsQuad.render(e)):(e.setRenderTarget(t),this.clear&&e.clear(),this._fsQuad.render(e))}setSize(e,t){this._edgesRT.setSize(e,t),this._weightsRT.setSize(e,t),this._materialEdges.uniforms.resolution.value.set(1/e,1/t),this._materialWeights.uniforms.resolution.value.set(1/e,1/t),this._materialBlend.uniforms.resolution.value.set(1/e,1/t)}dispose(){this._edgesRT.dispose(),this._weightsRT.dispose(),this._areaTexture.dispose(),this._searchTexture.dispose(),this._materialEdges.dispose(),this._materialWeights.dispose(),this._materialBlend.dispose(),this._fsQuad.dispose()}_getAreaTexture(){return`data:image/png;base64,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`}_getSearchTexture(){return`data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAEIAAAAhCAAAAABIXyLAAAAAOElEQVRIx2NgGAWjYBSMglEwEICREYRgFBZBqDCSLA2MGPUIVQETE9iNUAqLR5gIeoQKRgwXjwAAGn4AtaFeYLEAAAAASUVORK5CYII=`}},un={name:`LuminosityHighPassShader`,uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:1},smoothWidth:{value:1},defaultColor:{value:new E(0)},defaultOpacity:{value:0}},vertexShader:`

		varying vec2 vUv;

		void main() {

			vUv = uv;

			gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

		}`,fragmentShader:`

		uniform sampler2D tDiffuse;
		uniform vec3 defaultColor;
		uniform float defaultOpacity;
		uniform float luminosityThreshold;
		uniform float smoothWidth;

		varying vec2 vUv;

		void main() {

			vec4 texel = texture2D( tDiffuse, vUv );

			float v = luminance( texel.xyz );

			vec4 outputColor = vec4( defaultColor.rgb, defaultOpacity );

			float alpha = smoothstep( luminosityThreshold, luminosityThreshold + smoothWidth, v );

			gl_FragColor = mix( outputColor, texel, alpha );

		}`},dn=class e extends K{constructor(e,t=1,n,r){super(),this.strength=t,this.radius=n,this.threshold=r,this.resolution=e===void 0?new C(256,256):new C(e.x,e.y),this.clearColor=new E(0,0,0),this.needsSwap=!1,this.renderTargetsHorizontal=[],this.renderTargetsVertical=[],this.nMips=5;let i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);this.renderTargetBright=new w(i,a,{type:y}),this.renderTargetBright.texture.name=`UnrealBloomPass.bright`,this.renderTargetBright.texture.generateMipmaps=!1;for(let e=0;e<this.nMips;e++){let t=new w(i,a,{type:y});t.texture.name=`UnrealBloomPass.h`+e,t.texture.generateMipmaps=!1,this.renderTargetsHorizontal.push(t);let n=new w(i,a,{type:y});n.texture.name=`UnrealBloomPass.v`+e,n.texture.generateMipmaps=!1,this.renderTargetsVertical.push(n),i=Math.round(i/2),a=Math.round(a/2)}let o=un;this.highPassUniforms=j.clone(o.uniforms),this.highPassUniforms.luminosityThreshold.value=r,this.highPassUniforms.smoothWidth.value=.01,this.materialHighPassFilter=new k({uniforms:this.highPassUniforms,vertexShader:o.vertexShader,fragmentShader:o.fragmentShader}),this.separableBlurMaterials=[];let s=[6,10,14,18,22];i=Math.round(this.resolution.x/2),a=Math.round(this.resolution.y/2);for(let e=0;e<this.nMips;e++)this.separableBlurMaterials.push(this._getSeparableBlurMaterial(s[e])),this.separableBlurMaterials[e].uniforms.invSize.value=new C(1/i,1/a),i=Math.round(i/2),a=Math.round(a/2);this.compositeMaterial=this._getCompositeMaterial(this.nMips),this.compositeMaterial.uniforms.blurTexture1.value=this.renderTargetsVertical[0].texture,this.compositeMaterial.uniforms.blurTexture2.value=this.renderTargetsVertical[1].texture,this.compositeMaterial.uniforms.blurTexture3.value=this.renderTargetsVertical[2].texture,this.compositeMaterial.uniforms.blurTexture4.value=this.renderTargetsVertical[3].texture,this.compositeMaterial.uniforms.blurTexture5.value=this.renderTargetsVertical[4].texture,this.compositeMaterial.uniforms.bloomStrength.value=t,this.compositeMaterial.uniforms.bloomRadius.value=.1;let c=[1,.8,.6,.4,.2];this.compositeMaterial.uniforms.bloomFactors.value=c,this.bloomTintColors=[new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1),new v(1,1,1)],this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,this.copyUniforms=j.clone(Xt.uniforms),this.blendMaterial=new k({uniforms:this.copyUniforms,vertexShader:Xt.vertexShader,fragmentShader:Xt.fragmentShader,premultipliedAlpha:!0,blending:2,depthTest:!1,depthWrite:!1,transparent:!0}),this._oldClearColor=new E,this._oldClearAlpha=1,this._basic=new se,this._fsQuad=new q(null)}dispose(){for(let e=0;e<this.renderTargetsHorizontal.length;e++)this.renderTargetsHorizontal[e].dispose();for(let e=0;e<this.renderTargetsVertical.length;e++)this.renderTargetsVertical[e].dispose();this.renderTargetBright.dispose();for(let e=0;e<this.separableBlurMaterials.length;e++)this.separableBlurMaterials[e].dispose();this.compositeMaterial.dispose(),this.blendMaterial.dispose(),this._basic.dispose(),this._fsQuad.dispose()}setSize(e,t){let n=Math.round(e/2),r=Math.round(t/2);this.renderTargetBright.setSize(n,r);for(let e=0;e<this.nMips;e++)this.renderTargetsHorizontal[e].setSize(n,r),this.renderTargetsVertical[e].setSize(n,r),this.separableBlurMaterials[e].uniforms.invSize.value=new C(1/n,1/r),n=Math.round(n/2),r=Math.round(r/2)}render(t,n,r,i,a){t.getClearColor(this._oldClearColor),this._oldClearAlpha=t.getClearAlpha();let o=t.autoClear;t.autoClear=!1,t.setClearColor(this.clearColor,0),a&&t.state.buffers.stencil.setTest(!1),this.renderToScreen&&(this._fsQuad.material=this._basic,this._basic.map=r.texture,t.setRenderTarget(null),t.clear(),this._fsQuad.render(t)),this.highPassUniforms.tDiffuse.value=r.texture,this.highPassUniforms.luminosityThreshold.value=this.threshold,this._fsQuad.material=this.materialHighPassFilter,t.setRenderTarget(this.renderTargetBright),t.clear(),this._fsQuad.render(t);let s=this.renderTargetBright;for(let n=0;n<this.nMips;n++)this._fsQuad.material=this.separableBlurMaterials[n],this.separableBlurMaterials[n].uniforms.colorTexture.value=s.texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionX,t.setRenderTarget(this.renderTargetsHorizontal[n]),t.clear(),this._fsQuad.render(t),this.separableBlurMaterials[n].uniforms.colorTexture.value=this.renderTargetsHorizontal[n].texture,this.separableBlurMaterials[n].uniforms.direction.value=e.BlurDirectionY,t.setRenderTarget(this.renderTargetsVertical[n]),t.clear(),this._fsQuad.render(t),s=this.renderTargetsVertical[n];this._fsQuad.material=this.compositeMaterial,this.compositeMaterial.uniforms.bloomStrength.value=this.strength,this.compositeMaterial.uniforms.bloomRadius.value=this.radius,this.compositeMaterial.uniforms.bloomTintColors.value=this.bloomTintColors,t.setRenderTarget(this.renderTargetsHorizontal[0]),t.clear(),this._fsQuad.render(t),this._fsQuad.material=this.blendMaterial,this.copyUniforms.tDiffuse.value=this.renderTargetsHorizontal[0].texture,a&&t.state.buffers.stencil.setTest(!0),this.renderToScreen?(t.setRenderTarget(null),this._fsQuad.render(t)):(t.setRenderTarget(r),this._fsQuad.render(t)),t.setClearColor(this._oldClearColor,this._oldClearAlpha),t.autoClear=o}_getSeparableBlurMaterial(e){let t=[],n=e/3;for(let r=0;r<e;r++)t.push(.39894*Math.exp(-.5*r*r/(n*n))/n);return new k({defines:{KERNEL_RADIUS:e},uniforms:{colorTexture:{value:null},invSize:{value:new C(.5,.5)},direction:{value:new C(.5,.5)},gaussianCoefficients:{value:t}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				#include <common>

				varying vec2 vUv;

				uniform sampler2D colorTexture;
				uniform vec2 invSize;
				uniform vec2 direction;
				uniform float gaussianCoefficients[KERNEL_RADIUS];

				void main() {

					float weightSum = gaussianCoefficients[0];
					vec3 diffuseSum = texture2D( colorTexture, vUv ).rgb * weightSum;

					for ( int i = 1; i < KERNEL_RADIUS; i ++ ) {

						float x = float( i );
						float w = gaussianCoefficients[i];
						vec2 uvOffset = direction * invSize * x;
						vec3 sample1 = texture2D( colorTexture, vUv + uvOffset ).rgb;
						vec3 sample2 = texture2D( colorTexture, vUv - uvOffset ).rgb;
						diffuseSum += ( sample1 + sample2 ) * w;

					}

					gl_FragColor = vec4( diffuseSum, 1.0 );

				}`})}_getCompositeMaterial(e){return new k({defines:{NUM_MIPS:e},uniforms:{blurTexture1:{value:null},blurTexture2:{value:null},blurTexture3:{value:null},blurTexture4:{value:null},blurTexture5:{value:null},bloomStrength:{value:1},bloomFactors:{value:null},bloomTintColors:{value:null},bloomRadius:{value:0}},vertexShader:`

				varying vec2 vUv;

				void main() {

					vUv = uv;
					gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 );

				}`,fragmentShader:`

				varying vec2 vUv;

				uniform sampler2D blurTexture1;
				uniform sampler2D blurTexture2;
				uniform sampler2D blurTexture3;
				uniform sampler2D blurTexture4;
				uniform sampler2D blurTexture5;
				uniform float bloomStrength;
				uniform float bloomRadius;
				uniform float bloomFactors[NUM_MIPS];
				uniform vec3 bloomTintColors[NUM_MIPS];

				float lerpBloomFactor( const in float factor ) {

					float mirrorFactor = 1.2 - factor;
					return mix( factor, mirrorFactor, bloomRadius );

				}

				void main() {

					// 3.0 for backwards compatibility with previous alpha-based intensity
					vec3 bloom = 3.0 * bloomStrength * (
						lerpBloomFactor( bloomFactors[ 0 ] ) * bloomTintColors[ 0 ] * texture2D( blurTexture1, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 1 ] ) * bloomTintColors[ 1 ] * texture2D( blurTexture2, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 2 ] ) * bloomTintColors[ 2 ] * texture2D( blurTexture3, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 3 ] ) * bloomTintColors[ 3 ] * texture2D( blurTexture4, vUv ).rgb +
						lerpBloomFactor( bloomFactors[ 4 ] ) * bloomTintColors[ 4 ] * texture2D( blurTexture5, vUv ).rgb
					);

					float bloomAlpha = max( bloom.r, max( bloom.g, bloom.b ) );
					gl_FragColor = vec4( bloom, bloomAlpha );

				}`})}};dn.BlurDirectionX=new C(1,0),dn.BlurDirectionY=new C(0,1);var fn=`
varying vec2 vUv;
void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,pn=`
float pHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float pNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(mix(pHash(i), pHash(i + vec2(1.0, 0.0)), u.x), mix(pHash(i + vec2(0.0, 1.0)), pHash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float pFbm(vec2 p) {
    float value = 0.0;
    float amplitude = 0.5;
    for (int i = 0; i < 4; i++) {
        value += amplitude * pNoise(p);
        p = p * 2.03 + vec2(17.1, 9.2);
        amplitude *= 0.5;
    }
    return value;
}
`,mn=`
uniform sampler2D tBloom;
uniform sampler2D tStreak;
uniform vec3 uStreakTint;
uniform float uStreakStrength;
vec3 machiBloomed(vec2 uv) { return texture2D(tDiffuse, uv).rgb + texture2D(tBloom, uv).rgb; }
vec3 machiGlowed(vec2 uv) { return machiBloomed(uv) + texture2D(tStreak, uv).rgb * uStreakTint * uStreakStrength; }
`,hn=()=>({tBloom:{value:null},tStreak:{value:null},uStreakTint:{value:new E(.62,.74,1)},uStreakStrength:{value:0}}),J=e=>new k({vertexShader:fn,depthTest:!1,depthWrite:!1,...e}),gn=`
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uTexel;
uniform float uInkScale;
uniform float uDepthRange;
uniform float uThreshold;
uniform vec3 uInk;
uniform float uInkStrength;
uniform mat4 uProjInv;
uniform mat4 uCamWorld;
uniform float uTime;
uniform vec3 uMistColor;
uniform float uMistAmount;
uniform float uMistHeight;
uniform vec2 uWind;
uniform vec4 uGlowA;
uniform vec3 uGlowColorA;
uniform vec4 uGlowB;
uniform vec3 uGlowColorB;
uniform vec3 uCloudColor;
uniform float uCloudAmount;
uniform float uHaze;
uniform vec2 uHazeRange;
uniform float uLightning;
uniform vec3 uLightningColor;
uniform float uAspect;
varying vec2 vUv;
${pn}
float depthAt(vec2 uv) { return texture2D(tDepth, uv).x * uDepthRange; }
void main() {
    vec4 color = texture2D(tDiffuse, vUv);
    float raw = texture2D(tDepth, vUv).x;
    float d = raw * uDepthRange;
    bool sky = raw > 0.9999;
    // 墨线：平面上深度的二阶差分为零，只有轮廓和折角不为零。取样步长按屏幕像素（超采样时 uInkScale > 1），线宽不随超采样变。
    vec2 inkStep = uTexel * uInkScale;
    float l = depthAt(vUv - vec2(inkStep.x, 0.0));
    float r = depthAt(vUv + vec2(inkStep.x, 0.0));
    float u = depthAt(vUv + vec2(0.0, inkStep.y));
    float b = depthAt(vUv - vec2(0.0, inkStep.y));
    float lu = depthAt(vUv + vec2(-inkStep.x, inkStep.y));
    float rb = depthAt(vUv + vec2(inkStep.x, -inkStep.y));
    float ru = depthAt(vUv + inkStep);
    float lb = depthAt(vUv - inkStep);
    float laplace = abs(l + r - 2.0 * d) + abs(u + b - 2.0 * d) + 0.5 * (abs(lu + rb - 2.0 * d) + abs(ru + lb - 2.0 * d));
    float line = smoothstep(uThreshold, uThreshold * 2.6, laplace) * (sky ? 0.0 : 1.0);
    vec3 rgb = mix(color.rgb, uInk, line * uInkStrength);

    if (sky) {
#ifndef MACHI_CUTOUT
        // 天空：两层慢慢漂的云，闪电时从云里亮起来。
        vec2 p = vec2(vUv.x * uAspect, vUv.y) * 2.4 + vec2(uTime * 0.012, 0.0);
        float cloud = smoothstep(mix(0.62, 0.38, uCloudAmount), 0.85, pFbm(p)) * smoothstep(0.0, 0.55, vUv.y) * (0.35 + 0.65 * uCloudAmount);
        float wisp = smoothstep(0.55, 0.9, pFbm(p * 2.3 + vec2(uTime * 0.02, 3.1))) * (0.5 + 0.5 * uCloudAmount);
        rgb += uCloudColor * (cloud * 0.55 + wisp * 0.18);
        rgb += uLightningColor * uLightning * (0.18 + 1.1 * cloud + 0.4 * wisp);
        rgb = mix(rgb, uMistColor, uHaze * 0.7);
#endif
    } else {
        // 还原世界坐标，画贴地的雾。
        vec4 ndc = vec4(vUv * 2.0 - 1.0, raw * 2.0 - 1.0, 1.0);
        vec4 view = uProjInv * ndc;
        view /= view.w;
        vec3 world = (uCamWorld * view).xyz;
        float height = max(world.y, 0.0);
        float drift = pFbm(world.xz * 0.32 + uWind * uTime) * 0.65 + pFbm(world.xz * 0.9 - uWind * uTime * 1.7) * 0.35;
        float density = uMistAmount * exp(-height / uMistHeight) * (0.35 + 0.9 * drift);
        // 灯在雾里散开：离店门、路灯越近，雾越亮越暖。
        vec2 da = world.xz - uGlowA.xz;
        vec2 db = world.xz - uGlowB.xz;
        vec3 lit = uMistColor
            + uGlowColorA * exp(-dot(da, da) / (uGlowA.w * uGlowA.w)) * exp(-height / 2.2)
            + uGlowColorB * exp(-dot(db, db) / (uGlowB.w * uGlowB.w)) * exp(-height / 3.0);
        rgb = mix(rgb, lit, clamp(density, 0.0, 0.85));
        // 雾天：离镜头越远越灰。
        rgb = mix(rgb, uMistColor, uHaze * (0.3 + 0.7 * smoothstep(uHazeRange.x, uHazeRange.y, d)));
        rgb += rgb * uLightning * 0.18;
    }
    gl_FragColor = vec4(rgb, color.a);
}
`,_n=class extends K{constructor(e,t=!1){super(),l(this,`scene`,void 0),l(this,`material`,void 0),l(this,`quad`,void 0),this.scene=e,this.needsSwap=!1,this.material=J({uniforms:{tDiffuse:{value:null},tDepth:{value:null},uTexel:{value:new C},uInkScale:{value:1},uDepthRange:{value:100},uThreshold:{value:.05},uInk:{value:new E(724762)},uInkStrength:{value:.82},uProjInv:{value:new ie},uCamWorld:{value:new ie},uTime:{value:0},uMistColor:{value:new E},uMistAmount:{value:.22},uMistHeight:{value:.55},uWind:{value:new C(.05,.02)},uGlowA:{value:new A(0,0,0,2.4)},uGlowColorA:{value:new E},uGlowB:{value:new A(0,0,0,1.8)},uGlowColorB:{value:new E},uCloudColor:{value:new E},uCloudAmount:{value:1},uHaze:{value:0},uHazeRange:{value:new C(50,70)},uLightning:{value:0},uLightningColor:{value:new E(13228287)},uAspect:{value:16/9}},fragmentShader:gn,defines:t?{MACHI_CUTOUT:``}:{}}),this.quad=new q(this.material)}setSize(e,t){this.material.uniforms.uTexel.value.set(1/Math.max(1,e),1/Math.max(1,t)),this.material.uniforms.uAspect.value=e/Math.max(1,t)}render(e){this.material.uniforms.tDiffuse.value=this.scene.target.texture,this.material.uniforms.tDepth.value=this.scene.target.depthTexture,e.setRenderTarget(this.scene.lit),this.quad.render(e)}dispose(){this.material.dispose(),this.quad.dispose()}},vn=`
uniform sampler2D tDiffuse;
uniform vec2 uTexel;
uniform float uThreshold;
varying vec2 vUv;
${mn}
void main() {
    vec3 c = machiBloomed(vUv + uTexel * vec2(-1.0, -1.0))
        + machiBloomed(vUv + uTexel * vec2(1.0, -1.0))
        + machiBloomed(vUv + uTexel * vec2(-1.0, 1.0))
        + machiBloomed(vUv + uTexel * vec2(1.0, 1.0));
    c *= 0.25;
    float luminance = dot(c, vec3(0.2126, 0.7152, 0.0722));
    gl_FragColor = vec4(c * smoothstep(uThreshold, uThreshold + 0.5, luminance), 1.0);
}
`,yn=`
uniform sampler2D tDiffuse;
uniform vec2 uStep;
varying vec2 vUv;
void main() {
    vec3 sum = texture2D(tDiffuse, vUv).rgb * 0.2;
    float weights[4];
    weights[0] = 0.17; weights[1] = 0.13; weights[2] = 0.08; weights[3] = 0.04;
    for (int i = 0; i < 4; i++) {
        vec2 offset = uStep * float(i + 1);
        sum += (texture2D(tDiffuse, vUv + offset).rgb + texture2D(tDiffuse, vUv - offset).rgb) * weights[i];
    }
    gl_FragColor = vec4(sum, 1.0);
}
`,Y=()=>new w(1,1,{type:y,depthBuffer:!1}),bn=class extends K{constructor(e,t){super(),l(this,`scene`,void 0),l(this,`targets`,[Y(),Y()]),l(this,`bright`,void 0),l(this,`blur`,void 0),l(this,`quad`,new q),l(this,`width`,1),l(this,`texture`,void 0),this.scene=e,this.needsSwap=!1,this.bright=J({uniforms:{...t,tDiffuse:{value:null},uTexel:{value:new C},uThreshold:{value:1.1}},fragmentShader:vn}),this.blur=J({uniforms:{tDiffuse:{value:null},uStep:{value:new C}},fragmentShader:yn}),this.texture=this.targets[1].texture}setSize(e,t){this.width=Math.max(1,Math.round(e/4));let n=Math.max(1,Math.round(t/4));this.targets.forEach(e=>e.setSize(this.width,n)),this.bright.uniforms.uTexel.value.set(1/Math.max(1,e),1/Math.max(1,t))}render(e){let[t,n]=this.targets;this.bright.uniforms.tDiffuse.value=this.scene.lit.texture,this.quad.material=this.bright,e.setRenderTarget(t),this.quad.render(e);let r=t,i=n;[1,4,14].forEach(t=>{this.blur.uniforms.tDiffuse.value=r.texture,this.blur.uniforms.uStep.value.set(t/this.width,0),this.quad.material=this.blur,e.setRenderTarget(i),this.quad.render(e),[r,i]=[i,r]})}dispose(){this.targets.forEach(e=>e.dispose()),this.bright.dispose(),this.blur.dispose(),this.quad.dispose()}},xn=[6,10,14,18,22],Sn=new C(1,0),Cn=new C(0,1),wn=e=>{let t=e/3;return Array.from({length:e},(e,n)=>.39894*Math.exp(-.5*n*n/(t*t))/t)},Tn=(e,t)=>{let n=wn(e),r=[],i=[];for(let a=1;a<e;a+=t?2:1){let o=n[a],s=t&&a+1<e?n[a+1]:0;r.push(a+s/(o+s)),i.push(o+s)}return{center:n[0],offsets:r,weights:i}},En=e=>`
uniform sampler2D colorTexture;
uniform vec2 invSize;
uniform vec2 direction;
uniform float uCenter;
uniform float uOffsets[${e}];
uniform float uWeights[${e}];
varying vec2 vUv;
void main() {
    vec3 sum = texture2D(colorTexture, vUv).rgb * uCenter;
    for (int i = 0; i < ${e}; i++) {
        vec2 offset = direction * invSize * uOffsets[i];
        sum += (texture2D(colorTexture, vUv + offset).rgb + texture2D(colorTexture, vUv - offset).rgb) * uWeights[i];
    }
    gl_FragColor = vec4(sum, 1.0);
}
`,Dn=(e,t)=>{let{center:n,offsets:r,weights:i}=Tn(e,t);return J({uniforms:{colorTexture:{value:null},invSize:{value:new C},direction:{value:new C},uCenter:{value:n},uOffsets:{value:r},uWeights:{value:i}},fragmentShader:En(r.length)})},On=`
#include <common>
uniform sampler2D tDiffuse;
uniform float luminosityThreshold;
uniform float smoothWidth;
uniform vec2 uSpread;
varying vec2 vUv;
vec3 bright(vec2 uv) {
    vec3 texel = texture2D(tDiffuse, uv).rgb;
    return texel * smoothstep(luminosityThreshold, luminosityThreshold + smoothWidth, luminance(texel));
}
void main() {
#ifdef MACHI_SPREAD
    vec3 c = (bright(vUv - uSpread) + bright(vUv + vec2(uSpread.x, -uSpread.y))
        + bright(vUv + vec2(-uSpread.x, uSpread.y)) + bright(vUv + uSpread)) * 0.25;
#else
    vec3 c = bright(vUv);
#endif
    gl_FragColor = vec4(c, 1.0);
}
`,kn=class extends dn{constructor(e,t,n,r,i){super(new C(2,2),n,r,i),l(this,`scene`,void 0),l(this,`scale`,void 0),l(this,`quad`,new q),l(this,`oldClearColor`,new E),l(this,`highPass`,void 0),l(this,`blurX`,void 0),l(this,`blurY`,void 0),this.scene=e,this.scale=t,this.separableBlurMaterials.forEach(e=>e.dispose()),this.separableBlurMaterials=[];let a=xn.slice(0,this.nMips).map(e=>Math.max(2,Math.round(e*2/t)));this.blurX=a.map((e,t)=>Dn(e,t===0)),this.blurY=a.map(e=>Dn(e,!0)),this.highPass=J({uniforms:{tDiffuse:{value:null},luminosityThreshold:{value:i},smoothWidth:{value:.01},uSpread:{value:new C}},fragmentShader:On,defines:t>2?{MACHI_SPREAD:``}:{}}),this.materialHighPassFilter.dispose(),this.materialHighPassFilter=this.highPass}get texture(){return this.renderTargetsHorizontal[0].texture}setSize(e,t){let n=Math.max(1,Math.round(e/this.scale)),r=Math.max(1,Math.round(t/this.scale));this.renderTargetBright.setSize(n,r),this.highPass.uniforms.uSpread.value.set(this.scale/4/Math.max(1,e),this.scale/4/Math.max(1,t));for(let e=0;e<this.nMips;e+=1)this.renderTargetsHorizontal[e].setSize(n,r),this.renderTargetsVertical[e].setSize(n,r),this.blurX[e].uniforms.invSize.value.set(1/n,1/r),this.blurY[e].uniforms.invSize.value.set(1/n,1/r),n=Math.max(1,Math.round(n/2)),r=Math.max(1,Math.round(r/2))}render(e){e.getClearColor(this.oldClearColor);let t=e.getClearAlpha(),n=e.autoClear;e.autoClear=!1,e.setClearColor(this.clearColor,0);let r=(t,n)=>{this.quad.material=t,e.setRenderTarget(n),e.clear(),this.quad.render(e)};this.highPass.uniforms.tDiffuse.value=this.scene.lit.texture,this.highPass.uniforms.luminosityThreshold.value=this.threshold,r(this.highPass,this.renderTargetBright);let i=this.renderTargetBright;for(let e=0;e<this.nMips;e+=1){let t=this.blurX[e],n=this.blurY[e];t.uniforms.colorTexture.value=i.texture,t.uniforms.direction.value=Sn,r(t,this.renderTargetsHorizontal[e]),n.uniforms.colorTexture.value=this.renderTargetsHorizontal[e].texture,n.uniforms.direction.value=Cn,r(n,this.renderTargetsVertical[e]),i=this.renderTargetsVertical[e]}let a=this.compositeMaterial.uniforms;a.bloomStrength.value=this.strength,a.bloomRadius.value=this.radius,a.bloomTintColors.value=this.bloomTintColors,r(this.compositeMaterial,this.renderTargetsHorizontal[0]),e.setClearColor(this.oldClearColor,t),e.autoClear=n}dispose(){super.dispose(),this.highPass.dispose(),[...this.blurX,...this.blurY].forEach(e=>e.dispose()),this.quad.dispose()}},An=8,jn=5,Mn=48,Nn=`
uniform float uDepthRange;
uniform float uFocus;
uniform float uFocusBand;
uniform float uFocusFalloff;
uniform float uCocRadius;
uniform float uTiltRadius;
// 离焦圆的半径（全分辨率像素）：对焦面之前为负、之后为正；移轴按画面上下另算，当成后景。
float machiCoc(float depth01, vec2 uv) {
    float offset = depth01 * uDepthRange - uFocus;
    float coc = smoothstep(uFocusBand, uFocusBand + uFocusFalloff, abs(offset)) * uCocRadius * (offset < 0.0 ? -1.0 : 1.0);
    float tilt = smoothstep(0.2, 0.55, abs(uv.y - 0.5)) * uTiltRadius;
    return abs(coc) >= tilt ? coc : tilt;
}
`,Pn=`
uniform sampler2D tDiffuse;
uniform sampler2D tDepth;
uniform vec2 uSourceTexel;
varying vec2 vUv;
${Nn}
${mn}
float widest(float a, float b) { return abs(a) >= abs(b) ? a : b; }
void main() {
    vec2 o = uSourceTexel * 0.5;
    vec2 p0 = vUv + vec2(-o.x, -o.y);
    vec2 p1 = vUv + vec2(o.x, -o.y);
    vec2 p2 = vUv + vec2(-o.x, o.y);
    vec2 p3 = vUv + vec2(o.x, o.y);
#ifdef MACHI_CUTOUT
    float d0 = texture2D(tDepth, p0).x;
    float d1 = texture2D(tDepth, p1).x;
    float d2 = texture2D(tDepth, p2).x;
    float d3 = texture2D(tDepth, p3).x;
    float h0 = step(d0, 0.9999);
    float h1 = step(d1, 0.9999);
    float h2 = step(d2, 0.9999);
    float h3 = step(d3, 0.9999);
    float hits = h0 + h1 + h2 + h3;
    vec3 color = hits > 0.0
        ? (machiGlowed(p0) * h0 + machiGlowed(p1) * h1 + machiGlowed(p2) * h2 + machiGlowed(p3) * h3) / hits
        : (machiGlowed(p0) + machiGlowed(p1) + machiGlowed(p2) + machiGlowed(p3)) * 0.25;
    float coc = widest(
        widest(machiCoc(d0, p0) * h0, machiCoc(d1, p1) * h1),
        widest(machiCoc(d2, p2) * h2, machiCoc(d3, p3) * h3)
    );
#else
    vec3 color = (machiGlowed(p0) + machiGlowed(p1) + machiGlowed(p2) + machiGlowed(p3)) * 0.25;
    float coc = widest(
        widest(machiCoc(texture2D(tDepth, p0).x, p0), machiCoc(texture2D(tDepth, p1).x, p1)),
        widest(machiCoc(texture2D(tDepth, p2).x, p2), machiCoc(texture2D(tDepth, p3).x, p3))
    );
#endif
    gl_FragColor = vec4(color, coc);
}
`,Fn=`
uniform sampler2D tSource;
uniform vec2 uSourceTexel;
varying vec2 vUv;
float widest(float a, float b) { return abs(a) >= abs(b) ? a : b; }
void main() {
    vec2 o = uSourceTexel * 0.5;
    vec4 s0 = texture2D(tSource, vUv + vec2(-o.x, -o.y));
    vec4 s1 = texture2D(tSource, vUv + vec2(o.x, -o.y));
    vec4 s2 = texture2D(tSource, vUv + vec2(-o.x, o.y));
    vec4 s3 = texture2D(tSource, vUv + vec2(o.x, o.y));
    gl_FragColor = vec4((s0.rgb + s1.rgb + s2.rgb + s3.rgb) * 0.25, widest(widest(s0.a, s1.a), widest(s2.a, s3.a)));
}
`,In=`
uniform sampler2D tSource;
uniform vec2 uTexel;
uniform float uMaxCoc;
uniform float uLevelScale;
uniform float uTaps;
varying vec2 vUv;
// 每个取样点比上一个多转一个黄金角：方向用转一个黄金角的矩阵一路乘下去，不用每个点算一次 cos、sin。
const mat2 GOLDEN_TURN = mat2(-0.73736888, 0.67549029, -0.67549029, -0.73736888);
const float MARGIN = 1.2;
void main() {
    vec4 center = texture2D(tSource, vUv);
    float centerCoc = center.a / uLevelScale;
    vec4 far = vec4(0.0);
    vec4 near = vec4(0.0);
    vec2 direction = vec2(1.0, 0.0);
    for (int i = 0; i < ${Mn}; i++) {
        if (float(i) >= uTaps) break;
        float radius = sqrt((float(i) + 0.5) / uTaps) * uMaxCoc;
        vec4 tap = texture2D(tSource, vUv + direction * radius * uTexel);
        direction = GOLDEN_TURN * direction;
        float tapCoc = tap.a / uLevelScale;
        // 后景：取样点的圆与中心的圆里小的那个盖得到这里才收（清楚的前景不被身后的虚景糊上）。
        float farCoc = max(min(centerCoc, tapCoc), 0.0);
        float farWeight = clamp((farCoc - radius + MARGIN) / MARGIN, 0.0, 1.0);
        // 前景：自己的圆盖得到这里就收；清楚的点不算前景。
        float nearWeight = clamp((-tapCoc - radius + MARGIN) / MARGIN, 0.0, 1.0) * step(1.0, -tapCoc);
        far += vec4(tap.rgb, 1.0) * farWeight;
        near += vec4(tap.rgb, 1.0) * nearWeight;
    }
    vec3 farColor = far.a > 0.0 ? far.rgb / far.a : center.rgb;
    vec3 nearColor = near.a > 0.0 ? near.rgb / near.a : center.rgb;
    // 前景盖住的比例：圆盘约三分之一的样是前景时就算全盖住。
    float nearAlpha = clamp(near.a * 3.14159 / uTaps, 0.0, 1.0);
    gl_FragColor = vec4(mix(farColor, nearColor, nearAlpha), nearAlpha);
}
`,Ln=`
uniform sampler2D tSource;
uniform vec2 uTexel;
varying vec2 vUv;
void main() {
    vec2 o = uTexel * 0.5;
    gl_FragColor = (texture2D(tSource, vUv + vec2(-o.x, -o.y)) + texture2D(tSource, vUv + vec2(o.x, -o.y))
        + texture2D(tSource, vUv + vec2(-o.x, o.y)) + texture2D(tSource, vUv + vec2(o.x, o.y))) * 0.25;
}
`,Rn=`
uniform sampler2D tDiffuse;
uniform sampler2D tBokeh;
uniform sampler2D tDepth;
uniform sampler2D tCoverage;
uniform float uDofMix;
uniform vec2 uBlend;
uniform float uAberration;
uniform float uVignette;
uniform float uGrain;
uniform float uFade;
uniform float uStars;
uniform float uTime;
uniform float uAspect;
varying vec2 vUv;
${Nn}
${mn}
#include <tonemapping_pars_fragment>
float gHash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
    vec2 centered = vUv - 0.5;
    float edge = dot(centered, centered);
    // 边缘色差：红蓝沿径向错开，中间不动。
    vec2 shift = centered * edge * uAberration;
    vec3 sharp = vec3(
        machiGlowed(vUv + shift).r,
        machiGlowed(vUv).g,
        machiGlowed(vUv - shift).b
    );
    // 景深：这个像素自己离焦够多（超过散景那一层一两个像素）就用散景；虚掉的前景盖到这里也用散景。
    vec4 bokeh = texture2D(tBokeh, vUv);
    float depth01 = texture2D(tDepth, vUv).x;
    float own = smoothstep(uBlend.x, uBlend.y, abs(machiCoc(depth01, vUv)));
    float amount = (own + bokeh.a - own * bokeh.a) * uDofMix;
    vec3 color = mix(sharp, bokeh.rgb, clamp(amount, 0.0, 1.0));
#ifndef MACHI_CUTOUT
    // 晴夜的星星：天空像素上格子里稀疏的亮点，各自慢慢闪。
    if (uStars > 0.001 && depth01 > 0.9999) {
        vec2 sp = vec2(vUv.x * uAspect, vUv.y) * 140.0;
        vec2 cell = floor(sp);
        float starSeed = gHash(cell);
        vec2 starAt = vec2(gHash(cell + 3.7), gHash(cell + 9.1)) * 0.6 + 0.2;
        float star = step(0.984, starSeed) * smoothstep(0.24, 0.0, length(fract(sp) - starAt))
            * (0.55 + 0.45 * sin(uTime * (0.8 + starSeed * 3.0) + starSeed * 60.0));
        color += vec3(0.85, 0.9, 1.0) * star * uStars * 1.3 * smoothstep(0.1, 0.55, vUv.y);
    }
#endif
    // 暗角。
    vec2 v = centered * vec2(uAspect, 1.0);
    float vignette = smoothstep(1.15, 0.35, length(v) * 1.15);
    color *= mix(1.0, vignette, uVignette);
    // 颗粒：跟亮度走，暗部更细。
    float grain = gHash(vUv * vec2(1733.0, 977.0) + fract(uTime * 7.31)) - 0.5;
    color += grain * uGrain * (0.25 + dot(color, vec3(0.3333)));
#ifdef MACHI_CUTOUT
    float alpha = depth01 > 0.9999 ? 0.0 : clamp(texture2D(tCoverage, vUv).a, 0.0, 1.0);
    gl_FragColor = vec4(max(color, 0.0), alpha) * uFade;
#else
    gl_FragColor = vec4(max(color, 0.0) * uFade, 1.0);
#endif
    // 色调映射与 sRGB 编码（和 three 的 OutputPass 一样，defines 由 MachiPost 按渲染器的设置给）。
#ifdef NEUTRAL_TONE_MAPPING
    gl_FragColor.rgb = NeutralToneMapping(gl_FragColor.rgb);
#endif
#ifdef SRGB_TRANSFER
    gl_FragColor = sRGBTransferOETF(gl_FragColor);
#endif
}
`,zn=e=>{let t=0,n=e/2;for(;n>An&&t<4;)t+=1,n/=2;let r=Math.min(Mn,Math.max(12,Math.ceil(Math.PI*n*n/4)));return{level:t,levelCoc:n,taps:r,scale:2**(t+1)}},Bn=class extends K{constructor(e,t,n,r=!1){super(),l(this,`scene`,void 0),l(this,`chain`,Array.from({length:jn},Y)),l(this,`work`,[Y(),Y()]),l(this,`prefilter`,void 0),l(this,`downsample`,void 0),l(this,`gather`,void 0),l(this,`tent`,void 0),l(this,`material`,void 0),l(this,`quad`,new q),l(this,`fullSize`,new C(1,1)),l(this,`dofEnabled`,!0),l(this,`dofActive`,!0),l(this,`bokeh`,zn(0)),this.scene=e;let i={uDepthRange:{value:100},uFocus:{value:60},uFocusBand:{value:3},uFocusFalloff:{value:7},uCocRadius:{value:0},uTiltRadius:{value:0}};this.prefilter=J({uniforms:{...i,...t,tDiffuse:{value:null},tDepth:{value:null},uSourceTexel:{value:new C}},fragmentShader:Pn,defines:r?{MACHI_CUTOUT:``}:{}}),this.downsample=J({uniforms:{tSource:{value:null},uSourceTexel:{value:new C}},fragmentShader:Fn}),this.gather=J({uniforms:{tSource:{value:null},uTexel:{value:new C},uMaxCoc:{value:1},uLevelScale:{value:2},uTaps:{value:12}},fragmentShader:In}),this.tent=J({uniforms:{tSource:{value:null},uTexel:{value:new C}},fragmentShader:Ln}),this.material=J({uniforms:{...i,...t,tDiffuse:{value:null},tBokeh:{value:null},tDepth:{value:null},tCoverage:{value:null},uDofMix:{value:0},uBlend:{value:new C(1,3)},uAberration:{value:.012},uVignette:{value:.55},uGrain:{value:.035},uStars:{value:0},uFade:{value:1},uTime:{value:0},uAspect:{value:16/9}},fragmentShader:Rn,defines:{...r?{MACHI_CUTOUT:``}:{},...n.neutralToneMapping?{NEUTRAL_TONE_MAPPING:``}:{},...n.srgb?{SRGB_TRANSFER:``}:{}},toneMapped:!1})}setSize(e,t){this.fullSize.set(Math.max(1,e),Math.max(1,t)),this.chain.forEach((n,r)=>{let i=2**(r+1);n.setSize(Math.max(1,Math.round(e/i)),Math.max(1,Math.round(t/i)))}),this.material.uniforms.uAspect.value=e/Math.max(1,t)}configure(e,t,n){let r=this.material.uniforms,i=this.fullSize.y,a=Math.max(0,e.coc)*i,o=Math.max(0,e.tilt)*i;this.dofActive=this.dofEnabled&&(a>.5||o>.5),this.bokeh=zn(Math.max(a,o)),r.uDepthRange.value=t,r.uFocus.value=e.focus,r.uFocusBand.value=e.focusBand,r.uFocusFalloff.value=e.focusFalloff,r.uCocRadius.value=this.dofActive?a:0,r.uTiltRadius.value=this.dofActive?o:0,r.uDofMix.value=+!!this.dofActive,r.uBlend.value.set(.5*this.bokeh.scale,1.5*this.bokeh.scale),r.uAberration.value=e.aberration,r.uVignette.value=e.vignette,r.uGrain.value=e.grain,r.uStars.value=e.stars??0,r.uFade.value=e.fade??1,r.uTime.value=n}draw(e,t,n){this.quad.material=t,e.setRenderTarget(n),this.quad.render(e)}render(e,t){let n=this.material.uniforms,r=this.scene.target.depthTexture,i=this.scene.lit.texture;if(n.tBokeh.value=i,this.dofActive){let{level:t,levelCoc:a,taps:o,scale:s}=this.bokeh,[c]=this.chain;this.prefilter.uniforms.tDiffuse.value=i,this.prefilter.uniforms.tDepth.value=r,this.prefilter.uniforms.uSourceTexel.value.set(1/this.fullSize.x,1/this.fullSize.y),this.draw(e,this.prefilter,c);for(let n=1;n<=t;n+=1){let t=this.chain[n-1];this.downsample.uniforms.tSource.value=t.texture,this.downsample.uniforms.uSourceTexel.value.set(1/t.width,1/t.height),this.draw(e,this.downsample,this.chain[n])}let l=this.chain[t],[u,d]=this.work;u.setSize(l.width,l.height),d.setSize(l.width,l.height);let f=this.gather.uniforms;f.tSource.value=l.texture,f.uTexel.value.set(1/l.width,1/l.height),f.uMaxCoc.value=a,f.uLevelScale.value=s,f.uTaps.value=o,this.draw(e,this.gather,u),this.tent.uniforms.tSource.value=u.texture,this.tent.uniforms.uTexel.value.set(1/l.width,1/l.height),this.draw(e,this.tent,d),n.tBokeh.value=d.texture}n.tDiffuse.value=i,n.tDepth.value=r,n.tCoverage.value=this.scene.target.texture,this.draw(e,this.material,this.renderToScreen?null:t)}dispose(){this.chain.forEach(e=>e.dispose()),this.work.forEach(e=>e.dispose()),this.prefilter.dispose(),this.downsample.dispose(),this.gather.dispose(),this.tent.dispose(),this.material.dispose(),this.quad.dispose()}},Vn=4,Hn=e=>{let t=new Set;return Object.values(e).forEach(e=>{e instanceof ee?t.add(e):Array.isArray(e)&&e.forEach(e=>{e instanceof ee&&t.add(e)})}),t},Un=(e,t,n)=>{let r=new fe(e,t);r.type=ke;let i=new w(e,t,{type:y,samples:n,depthTexture:r});return i.texture.name=`machi:scene`,i},Wn=class{constructor(e,t,n,r,i=!1){l(this,`renderer`,void 0),l(this,`sceneGraph`,void 0),l(this,`camera`,void 0),l(this,`composer`,void 0),l(this,`scene`,void 0),l(this,`atmosphere`,void 0),l(this,`bloom`,void 0),l(this,`streaks`,void 0),l(this,`lens`,void 0),l(this,`fxaa`,void 0),l(this,`smaa`,void 0),l(this,`glow`,hn()),l(this,`black`,new Ae(new Uint8Array([0,0,0,255]),1,1)),l(this,`bufferSize`,new C),l(this,`bloomAllowed`,!0),l(this,`streaksAllowed`,!0),l(this,`bloomStrength`,.5),l(this,`streakStrength`,.55),this.renderer=e,this.sceneGraph=t,this.camera=n;let a=e.getDrawingBufferSize(new C),o=Y();o.texture.name=`machi:lit`,o.setSize(a.x,a.y),this.scene={target:Un(a.x,a.y,r.samples),lit:o},this.composer=new nn(e,new w(a.x,a.y,{type:pe,depthBuffer:!1})),this.black.needsUpdate=!0,this.atmosphere=new _n(this.scene,i),this.composer.addPass(this.atmosphere),this.bloom=new kn(this.scene,Vn,.5,.62,.86),this.composer.addPass(this.bloom),this.streaks=new bn(this.scene,this.glow),this.composer.addPass(this.streaks),this.lens=new Bn(this.scene,this.glow,{neutralToneMapping:e.toneMapping===7,srgb:_e.getTransfer(e.outputColorSpace)===de},i),this.composer.addPass(this.lens),this.fxaa=new an,this.composer.addPass(this.fxaa),this.smaa=new ln;let s=this.smaa;[s._edgesRT,s._weightsRT].forEach(e=>{e&&(e.texture.type=pe)}),this.composer.addPass(this.smaa),this.setQuality(r)}get sceneTarget(){return this.scene.target}setSize(){let{x:e,y:t}=this.renderer.getDrawingBufferSize(this.bufferSize);this.composer.setPixelRatio(1),this.composer.setSize(e,t),this.scene.target.setSize(e,t),this.scene.lit.setSize(e,t)}setQuality(e){let t=this.scene.target;if(t.samples!==e.samples){var n;this.scene.target=Un(t.width,t.height,e.samples),(n=t.depthTexture)==null||n.dispose(),t.dispose()}this.atmosphere.material.uniforms.uInkScale.value=e.inkScale,this.bloomAllowed=e.bloom,this.streaksAllowed=e.streaks,this.lens.dofEnabled=e.dof,this.fxaa.enabled=e.postAA===`fxaa`,this.smaa.enabled=e.postAA===`smaa`,this.applyGlow()}compile(){let e=this.composer.passes.filter(e=>e!==this.fxaa&&e!==this.smaa||e.enabled),t=e[e.length-1],n=new me;n.setAttribute(`position`,new De([-1,3,0,-1,-1,0,3,-1,0],3)),n.setAttribute(`uv`,new De([0,2,0,0,2,0],2));let r=new oe(n),i=new we(-1,1,1,-1,0,1),a=new Ce;e.forEach(e=>{Hn(e).forEach(n=>{r.material=n,it(this.renderer,this.composer.renderTarget1,r,i,a),e===t&&it(this.renderer,null,r,i,a)})}),r.geometry.dispose()}setGlow(e,t){(e!==this.bloomStrength||t!==this.streakStrength)&&(this.bloomStrength=e,this.streakStrength=t,this.applyGlow())}applyGlow(){this.bloom.strength=this.bloomStrength,this.bloom.enabled=this.bloomAllowed&&this.bloomStrength>.005,this.streaks.enabled=this.streaksAllowed&&this.streakStrength>.005,this.glow.tBloom.value=this.bloom.enabled?this.bloom.texture:this.black,this.glow.tStreak.value=this.streaks.enabled?this.streaks.texture:this.black,this.glow.uStreakStrength.value=this.streakStrength}render(e,t,n,r){let i=this.camera,a=i.far-i.near,o=this.atmosphere.material.uniforms;o.uDepthRange.value=a,o.uThreshold.value=Math.max(.004,e*o.uInkScale.value*.7),o.uProjInv.value.copy(i.projectionMatrixInverse),o.uCamWorld.value.copy(i.matrixWorld),o.uTime.value=n.time,o.uMistColor.value.copy(n.mistColor),o.uMistAmount.value=n.mistAmount,o.uCloudColor.value.copy(n.cloudColor),o.uCloudAmount.value=n.cloudAmount,o.uHaze.value=n.haze,o.uHazeRange.value.set(t-i.near-8,t-i.near+14),o.uLightning.value=n.lightning,o.uGlowA.value.copy(n.glowA),o.uGlowColorA.value.copy(n.glowColorA),o.uGlowB.value.copy(n.glowB),o.uGlowColorB.value.copy(n.glowColorB),o.uWind.value.copy(n.wind),this.lens.configure({...r,focus:r.focus-i.near,stars:n.stars},a,n.time),this.renderer.setRenderTarget(this.scene.target),this.renderer.clear(),this.renderer.render(this.sceneGraph,i),this.composer.render()}dispose(){var e;this.atmosphere.dispose(),this.bloom.dispose(),this.streaks.dispose(),this.lens.dispose(),this.black.dispose(),this.fxaa.dispose(),this.smaa.dispose(),this.composer.dispose(),(e=this.scene.target.depthTexture)==null||e.dispose(),this.scene.target.dispose(),this.scene.lit.dispose()}},Gn=.012,Kn=(e,t)=>{let n=8/e.aperture,r=e.dofRange/Math.max(.001,t);return{focusBand:3.4*r/n,focusFalloff:7.5*r/Math.sqrt(n),coc:Gn*e.dof*n,tilt:Gn*Math.max(1,e.dof)*e.tiltShift}},qn={off:0,low:1024,high:2048},Jn={off:0,low:.3,high:.5},Yn=2,Xn=3,Zn=2,Qn=1,$n=4,er={high:`low`,low:`off`,off:`off`},tr={smaa:`fxaa`,fxaa:`off`},nr={1:.75,.75:.5},rr=[e=>e.antialias===`ssaa`?{...e,antialias:`smaa`,msaa:!0}:e.renderScale>1?{...e,renderScale:1}:null,e=>e.antialias===`smaa`&&e.msaa?{...e,msaa:!1}:null,e=>e.glow?{...e,glow:!1}:null,e=>e.reflections===`off`?null:{...e,reflections:er[e.reflections]},e=>e.dof?{...e,dof:!1}:null,e=>{let t=nr[e.renderScale];return t?{...e,renderScale:t}:null},e=>{let t=tr[e.antialias];return t?{...e,antialias:t}:null},e=>e.shadows===`off`?null:{...e,shadows:er[e.shadows]}],ir=21,ar=1e3/90,or=1.33,sr=2,cr=.95,lr=1.2,ur=()=>({refresh:0,slowChecks:0,degradedAverage:0,displayFloor:0}),dr=e=>e>0?Math.min(ir,Math.max(ar,e*or)):ir,fr=(e,t)=>{let n=[...t].sort((e,t)=>e-t),r=n[Math.floor(n.length*.1)]??0,i=n[Math.floor(n.length*.9)]??0,a=t.reduce((e,t)=>e+t,0)/Math.max(1,t.length),o=e.degradedAverage>0&&a>=e.degradedAverage*cr&&i<=r*lr,s=o?r:e.displayFloor,c=e.refresh>0&&!o?Math.min(e.refresh,r):r,l=Math.max(c,s),u=dr(l);if(a<=u)return{state:{refresh:l,slowChecks:0,degradedAverage:0,displayFloor:s},degrade:!1,average:a,threshold:u};let d=e.slowChecks+1;return d<sr?{state:{refresh:l,slowChecks:d,degradedAverage:0,displayFloor:s},degrade:!1,average:a,threshold:u}:{state:{refresh:l,slowChecks:0,degradedAverage:a,displayFloor:s},degrade:!0,average:a,threshold:u}},pr=(e,t)=>({renderScale:e.renderScale===`global`?t.scale:e.renderScale,antialias:e.antialias===`global`?t.antialias===`off`?`off`:`smaa`:e.antialias,msaa:!0,shadows:e.shadows,reflections:e.reflections,glow:e.glow,dof:!0}),mr=(e,t)=>{let r=pr(e,t.previewMode?n:t.global),i=e.adaptive&&!t.previewMode?Math.max(0,Math.floor(t.degrade)):0,a=0;for(let e=0,t=0;a<i&&t<rr.length;e+=1){let n=rr[e%rr.length](r);n?(r=n,a+=1,t=0):t+=1}let{antialias:o,shadows:s,glow:c,renderScale:l}=r;t.previewMode&&(o===`ssaa`&&(o=`smaa`),s===`high`&&(s=`low`),c=!1,l=1);let u=Math.min(Math.max(1,t.devicePixelRatio||1),Yn),d=t.previewMode?Qn:u*Math.min(1,l),f=l>1?Math.max(d,Math.min(d*l,Xn)):d,p=o===`ssaa`?Math.max(f,Math.min(f*Zn,Xn)):f;return{pixelRatio:p,samples:o===`smaa`&&r.msaa&&!t.previewMode?$n:0,postAA:o===`fxaa`?`fxaa`:o===`smaa`?`smaa`:`none`,inkScale:p/d,shadowMapSize:qn[s],reflectionScale:Jn[r.reflections],bloom:c,streaks:c,dof:r.dof,antialias:o,renderScale:l,degrade:a}},X=9.5,Z=4,hr=`
uniform vec4 uRoofs[${Z}];
uniform float uRoofY[${Z}];
uniform float uGroundY;
uniform float uHalf;
float kGround(vec2 p) {
    float ground = uGroundY;
    for (int i = 0; i < ${Z}; i++) {
        vec4 r = uRoofs[i];
        if (p.x > r.x && p.x < r.z && p.y > r.y && p.y < r.w) ground = max(ground, uRoofY[i]);
    }
    return ground;
}
float kHash1(float n) { return fract(sin(n) * 43758.5453123); }
`,gr=`
uniform float uTime;
uniform vec2 uWind;
uniform float uLength;
uniform float uSpeed;
uniform float uDensity;
uniform vec4 uGlints[3];
attribute vec4 aSeed;
attribute float aEnd;
varying float vAlpha;
varying float vGlint;
${hr}
void main() {
    vec2 base = aSeed.xy;
    float ground = kGround(base);
    float fall = ${X.toFixed(2)} - ground;
    float speed = uSpeed * (0.85 + 0.3 * aSeed.w);
    float y = ${X.toFixed(2)} - mod(uTime * speed + aSeed.z * fall, fall);
    float drop = ${X.toFixed(2)} - y;
    vec3 head = vec3(base.x + uWind.x * drop, y, base.y + uWind.y * drop);
    vec3 dir = normalize(vec3(-uWind.x, 1.0, -uWind.y));
    vec3 position = head + dir * uLength * aEnd * (0.75 + 0.5 * aSeed.w);
    position.y = max(position.y, ground);
    float inside = step(abs(head.x), uHalf + 0.1) * step(abs(head.z), uHalf + 0.1);
    float visible = step(aSeed.w, uDensity);
    vAlpha = (1.0 - aEnd * 0.85) * inside * visible * smoothstep(0.0, 0.6, y - ground);
    // 落进灯光里的雨丝被照亮（场景给的几处灯）。
    vGlint = 0.0;
    for (int i = 0; i < 3; i++) {
        vec3 d = head - uGlints[i].xyz;
        vGlint += exp(-dot(d, d) / (uGlints[i].w * uGlints[i].w));
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`,_r=`
uniform vec3 uColor;
uniform vec3 uGlintColor;
uniform float uOpacity;
varying float vAlpha;
varying float vGlint;
void main() {
    float glint = min(1.0, vGlint);
    vec3 color = mix(uColor, uGlintColor, glint) * (1.0 + 2.2 * glint);
    gl_FragColor = vec4(color * vAlpha * uOpacity, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`,vr=`
uniform float uTime;
uniform float uRate;
uniform float uDensity;
attribute vec4 aSeed;
varying vec2 vUv;
varying float vLife;
${hr}
void main() {
    float cycle = uTime * uRate * (0.8 + 0.4 * aSeed.w) + aSeed.z;
    float index = floor(cycle);
    float life = fract(cycle);
    vec2 p = vec2(kHash1(index * 12.9898 + aSeed.x * 78.233), kHash1(index * 39.346 + aSeed.y * 11.135)) * 2.0 - 1.0;
    p *= uHalf - 0.05;
    float ground = kGround(p);
    float visible = step(aSeed.w, uDensity);
    float size = (0.06 + 0.24 * life) * visible;
    vUv = uv;
    vLife = life;
    vec3 local = vec3(position.x * size, 0.0, position.y * size);
    vec4 world = modelMatrix * vec4(local + vec3(p.x, ground + 0.012, p.y), 1.0);
    gl_Position = projectionMatrix * viewMatrix * world;
}
`,yr=`
uniform vec3 uColor;
varying vec2 vUv;
varying float vLife;
void main() {
    float d = length(vUv - 0.5) * 2.0;
    float ring = smoothstep(0.62, 0.86, d) * (1.0 - smoothstep(0.86, 1.0, d));
    float alpha = ring * (1.0 - vLife) * 1.1;
    gl_FragColor = vec4(uColor * alpha, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`,br=`
uniform float uTime;
attribute vec4 aDrip; // x, z, 起点高度, 落点高度
attribute vec2 aTiming; // 周期, 相位
varying vec2 vUv;
varying float vMode;
varying float vFade;
void main() {
    float height = aDrip.z - aDrip.w;
    float fallTime = sqrt(2.0 * height / 9.8);
    float splashTime = 0.28;
    float t = mod(uTime + aTiming.y * aTiming.x, aTiming.x);
    vec3 right = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vec3 up = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vec3 world;
    if (t < fallTime) {
        // 下落：越落越拉长的水滴，朝镜头的小竖条。
        float y = aDrip.z - 0.5 * 9.8 * t * t;
        float stretch = 0.03 + 0.05 * (t / fallTime);
        world = vec3(aDrip.x, y, aDrip.y) + right * position.x * 0.026 + vec3(0.0, 1.0, 0.0) * position.y * stretch;
        vMode = 0.0;
        vFade = 1.0;
    } else if (t < fallTime + splashTime) {
        // 溅开：地上一个扩散的扁圆环。
        float s = (t - fallTime) / splashTime;
        world = vec3(aDrip.x + position.x * (0.05 + 0.16 * s), aDrip.w + 0.014, aDrip.y + position.y * (0.05 + 0.16 * s));
        vMode = 1.0;
        vFade = 1.0 - s;
    } else {
        world = vec3(0.0, -50.0, 0.0);
        vMode = 0.0;
        vFade = 0.0;
    }
    vUv = uv;
    gl_Position = projectionMatrix * viewMatrix * vec4(world, 1.0);
}
`,xr=`
uniform float uTime;
uniform vec2 uWind;
uniform float uDensity;
uniform float uPixelsPerUnit;
uniform vec4 uGlints[3];
attribute vec4 aSeed;
varying float vAlpha;
varying float vGlint;
${hr}
void main() {
    vec2 base = aSeed.xy;
    float ground = kGround(base);
    float fall = ${X.toFixed(2)} - ground;
    float speed = 0.75 + 0.45 * aSeed.w;
    float y = ${X.toFixed(2)} - mod(uTime * speed + aSeed.z * fall, fall);
    float drop = ${X.toFixed(2)} - y;
    // 左右飘：两层不同周期的摆，加上风。
    float sway = sin(uTime * 1.1 + aSeed.z * 40.0) * 0.22 + sin(uTime * 2.3 + aSeed.w * 23.0) * 0.08;
    vec3 position = vec3(base.x + uWind.x * drop * 0.6 + sway, y, base.y + uWind.y * drop * 0.6 + sway * 0.6);
    float inside = step(abs(position.x), uHalf + 0.1) * step(abs(position.z), uHalf + 0.1);
    float visible = step(aSeed.w, uDensity);
    vAlpha = inside * visible * smoothstep(0.0, 0.35, y - ground);
    vGlint = 0.0;
    for (int i = 0; i < 3; i++) {
        vec3 d = position - uGlints[i].xyz;
        vGlint += exp(-dot(d, d) / (uGlints[i].w * uGlints[i].w));
    }
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = (0.05 + 0.06 * aSeed.w) * uPixelsPerUnit * visible;
}
`,Sr=`
uniform vec3 uColor;
uniform vec3 uGlintColor;
varying float vAlpha;
varying float vGlint;
void main() {
    float d = length(gl_PointCoord - 0.5) * 2.0;
    float alpha = (1.0 - smoothstep(0.35, 1.0, d)) * vAlpha;
    if (alpha < 0.01) discard;
    vec3 color = mix(uColor, uGlintColor, min(1.0, vGlint) * 0.6);
    gl_FragColor = vec4(color, alpha * 0.9);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`,Cr=`
uniform vec3 uColor;
uniform float uAmount;
varying vec2 vUv;
varying float vMode;
varying float vFade;
void main() {
    vec2 c = vUv - 0.5;
    float alpha;
    if (vMode < 0.5) {
        alpha = 1.0 - smoothstep(0.3, 0.5, length(c * vec2(1.0, 0.55)));
    } else {
        float d = length(c) * 2.0;
        alpha = smoothstep(0.6, 0.85, d) * (1.0 - smoothstep(0.85, 1.0, d)) * 0.8;
    }
    gl_FragColor = vec4(uColor * alpha * vFade * 1.3 * uAmount, 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
}
`,wr=e=>(e.transparent=!0,e.depthWrite=!1,e.blending=2,e),Tr=class{constructor(e,t,n,r){l(this,`blend`,void 0),l(this,`group`,new te),l(this,`rainMaterial`,void 0),l(this,`splashMaterial`,void 0),l(this,`dripMaterial`,void 0),l(this,`snowMaterial`,void 0),l(this,`rain`,void 0),l(this,`splashes`,void 0),l(this,`drips`,void 0),l(this,`snow`,void 0),l(this,`geometries`,[]),l(this,`glintRadii`,void 0),this.blend=t,this.group.name=`Weather`;let i=Array.from({length:Z},(e,t)=>n.roofs[t]),a={uRoofs:{value:i.map(e=>e?new A(e.x0,e.z0,e.x1,e.z1):new A(0,0,0,0))},uRoofY:{value:i.map(e=>(e==null?void 0:e.y)??-100)},uGroundY:{value:n.groundY},uHalf:{value:n.half}},o=n.half,s=n.glints;this.glintRadii=[0,1,2].map(e=>{var t;return((t=s[e])==null?void 0:t.radius)??.001});let c=new C(Math.sin(n.windYaw),Math.cos(n.windYaw)).multiplyScalar(n.windSlant),u=new me,d=new Float32Array(r.rain*2*4),f=new Float32Array(r.rain*2),p=new Float32Array(r.rain*2*3);for(let e=0;e<r.rain;e+=1){let t=[(Math.random()*2-1)*(o+.6),(Math.random()*2-1)*(o+.6),Math.random(),Math.random()];for(let n=0;n<2;n+=1)d.set(t,(e*2+n)*4),f[e*2+n]=n}u.setAttribute(`position`,new O(p,3)),u.setAttribute(`aSeed`,new O(d,4)),u.setAttribute(`aEnd`,new O(f,1)),u.boundingSphere=new Ee(new v(0,X/2,0),14),this.rainMaterial=e.track(wr(new k({vertexShader:gr,fragmentShader:_r,uniforms:{...a,uTime:{value:0},uWind:{value:c},uLength:{value:.42},uSpeed:{value:11},uDensity:{value:.8},uColor:{value:new E},uGlintColor:{value:new E},uGlints:{value:[0,1,2].map(e=>{let t=s[e];return t?new A(t.position.x,t.position.y,t.position.z,t.radius):new A(0,-100,0,.001)})},uOpacity:{value:.3}}})));let m=new ne(u,this.rainMaterial);m.name=`Weather/rain`,m.frustumCulled=!1,m.renderOrder=5,this.rain=m;let h=new _,g=new ce(1,1);h.index=g.index,h.setAttribute(`position`,g.getAttribute(`position`)),h.setAttribute(`uv`,g.getAttribute(`uv`));let ee=new Float32Array(r.splash*4);for(let e=0;e<r.splash;e+=1)ee.set([Math.random(),Math.random(),Math.random()*10,Math.random()],e*4);h.setAttribute(`aSeed`,new be(ee,4)),h.instanceCount=r.splash,this.splashMaterial=e.track(wr(new k({vertexShader:vr,fragmentShader:yr,uniforms:{...a,uTime:{value:0},uRate:{value:1.6},uDensity:{value:.8},uColor:{value:new E}}})));let y=new oe(h,this.splashMaterial);y.name=`Weather/splashes`,y.frustumCulled=!1,y.renderOrder=4,this.splashes=y;let re=n.drips.map(e=>[e.x,e.z,e.from,e.to]),ie=n.drips.map(e=>[e.period,e.phase]),b=new _;b.index=g.index,b.setAttribute(`position`,g.getAttribute(`position`)),b.setAttribute(`uv`,g.getAttribute(`uv`)),b.setAttribute(`aDrip`,new be(new Float32Array(re.flat()),4)),b.setAttribute(`aTiming`,new be(new Float32Array(ie.flat()),2)),b.instanceCount=re.length,this.dripMaterial=e.track(wr(new k({vertexShader:br,fragmentShader:Cr,uniforms:{uTime:{value:0},uColor:{value:new E},uAmount:{value:1}}}))),this.dripMaterial.side=2;let x=new oe(b,this.dripMaterial);x.name=`Weather/drips`,x.frustumCulled=!1,x.renderOrder=5,this.drips=x;let S=new me,w=new Float32Array(r.snow*4);for(let e=0;e<r.snow;e+=1)w.set([(Math.random()*2-1)*(o+.6),(Math.random()*2-1)*(o+.6),Math.random(),Math.random()],e*4);S.setAttribute(`position`,new O(new Float32Array(r.snow*3),3)),S.setAttribute(`aSeed`,new O(w,4)),this.snowMaterial=e.track(new k({vertexShader:xr,fragmentShader:Sr,uniforms:{...a,uTime:{value:0},uWind:{value:c},uDensity:{value:.8},uPixelsPerUnit:{value:60},uColor:{value:new E},uGlintColor:{value:new E},uGlints:this.rainMaterial.uniforms.uGlints},transparent:!0,depthWrite:!1}));let T=new ae(S,this.snowMaterial);T.name=`Weather/snow`,T.frustumCulled=!1,T.renderOrder=5,this.snow=T,this.geometries.push(u,h,b,S,g),this.group.add(m,y,x,T),this.syncColors()}syncColors(){let e=this.blend.get(`skyBottom`).clone().lerp(new E(14674431),.72);this.rainMaterial.uniforms.uColor.value.copy(e),this.rainMaterial.uniforms.uGlintColor.value.copy(this.blend.get(`streetLight`)).lerp(this.blend.get(`interiorLight`),.4),this.splashMaterial.uniforms.uColor.value.copy(e).multiplyScalar(.8),this.dripMaterial.uniforms.uColor.value.copy(e).lerp(this.blend.get(`interiorLight`),.25),this.snowMaterial.uniforms.uColor.value.set(16054268).lerp(this.blend.get(`hemiSky`),.18),this.snowMaterial.uniforms.uGlintColor.value.copy(this.blend.get(`streetLight`))}update(e){let t=Math.min(1,e.rain),n=Math.max(.15,t);this.rain.visible=t>.01,this.splashes.visible=t>.01,this.rainMaterial.uniforms.uTime.value=e.time,this.rainMaterial.uniforms.uDensity.value=Math.min(1,t*4)*(.35+.65*n),this.splashMaterial.uniforms.uTime.value=e.time,this.splashMaterial.uniforms.uDensity.value=Math.min(1,t*4)*(.3+.7*n),this.drips.visible=e.wetness>.05,this.dripMaterial.uniforms.uTime.value=e.time,this.dripMaterial.uniforms.uAmount.value=Math.min(1,e.wetness*1.2);let r=Math.min(1,e.snow);this.snow.visible=r>.01,this.snowMaterial.uniforms.uTime.value=e.time,this.snowMaterial.uniforms.uDensity.value=r*.85,this.snowMaterial.uniforms.uPixelsPerUnit.value=e.pixelsPerUnit,this.rainMaterial.uniforms.uGlints.value.forEach((t,n)=>{t.w=Math.max(.001,this.glintRadii[n]*e.glint)})}dispose(){this.geometries.forEach(e=>e.dispose())}},Er=class{constructor(){l(this,`texture`,void 0),l(this,`context`,void 0);let e=document.createElement(`canvas`);e.width=4,e.height=256,this.context=e.getContext(`2d`),this.texture=new xe(e),this.texture.colorSpace=ye}paint(e,t){let n=this.context.createLinearGradient(0,0,0,256);n.addColorStop(0,`#${e.getHexString()}`),n.addColorStop(1,`#${t.getHexString()}`),this.context.fillStyle=n,this.context.fillRect(0,0,4,256),this.texture.needsUpdate=!0}dispose(){this.texture.dispose()}},Q={night:new v(-6.5,14,-5).normalize(),dusk:new v(-11,5.5,6).normalize(),day:new v(-6,16,8).normalize()},Dr=17,Or=.012,kr=class{constructor(e,t){l(this,`blend`,void 0),l(this,`group`,new te),l(this,`moon`,void 0),l(this,`hemi`,void 0),l(this,`direction`,new v().copy(Q.night)),l(this,`shadowDirection`,new v().copy(Q.night)),this.blend=e,this.group.name=`SkyLights`,this.hemi=new S(16777215,16777215,2.1),this.hemi.name=`Lights/hemi`,this.moon=new Oe(16777215,1.35),this.moon.name=`Lights/moon`,this.moon.position.copy(this.direction).multiplyScalar(Dr),this.moon.target.position.set(0,0,0),this.moon.castShadow=t>0,this.moon.shadow.mapSize.setScalar(t>0?t:1024);let n=this.moon.shadow.camera;n.left=-9.5,n.right=9.5,n.top=9.5,n.bottom=-9.5,n.near=1,n.far=40,this.moon.shadow.bias=-6e-4,this.moon.shadow.normalBias=.025,this.moon.shadow.radius=3,this.moon.shadow.autoUpdate=!1,this.group.add(this.hemi,this.moon,this.moon.target),this.sync()}sync(){this.hemi.color.copy(this.blend.get(`hemiSky`)),this.hemi.groundColor.copy(this.blend.get(`hemiGround`)),this.moon.color.copy(this.blend.get(`moon`))}update(e){let t=e.daylight;t<=H.dusk?this.direction.lerpVectors(Q.night,Q.dusk,t/H.dusk):this.direction.lerpVectors(Q.dusk,Q.day,(t-H.dusk)/(1-H.dusk)),this.direction.normalize(),this.moon.position.copy(this.direction).multiplyScalar(Dr),this.direction.distanceTo(this.shadowDirection)>Or&&(this.shadowDirection.copy(this.direction),this.invalidateShadows()),this.hemi.intensity=e.hemiIntensity*(1+1.5*e.flash),this.moon.intensity=e.sunIntensity*(1+1.2*e.flash)}invalidateShadows(){this.moon.shadow.needsUpdate=!0}settleShadows(){this.direction.equals(this.shadowDirection)||(this.shadowDirection.copy(this.direction),this.invalidateShadows())}setShadowMapSize(e){var t;let n=e>0;this.moon.castShadow!==n&&(this.moon.castShadow=n,this.invalidateShadows()),n&&this.moon.shadow.mapSize.x!==e&&(this.moon.shadow.mapSize.set(e,e),(t=this.moon.shadow.map)==null||t.dispose(),this.moon.shadow.map=null,this.invalidateShadows())}dispose(){var e;(e=this.moon.shadow.map)==null||e.dispose()}},Ar=new Map,jr=new Set,Mr=()=>jr.forEach(e=>e()),Nr=(e,t)=>{Ar.get(e)!==t&&(Ar.set(e,t),Mr())},Pr=e=>{Ar.delete(e)&&Mr()},Fr=new Map,Ir=new Set,Lr=()=>Ir.forEach(e=>e()),Rr=(e,t)=>{Fr.get(e)!==t&&(Fr.set(e,t),Lr())},zr=e=>{Fr.delete(e)&&Lr()},$=e=>{if(e.aborted)throw new DOMException(`Aborted`,`AbortError`)},Br=e=>[e.backgroundColor,e.primaryColor,e.accentColor,e.secondaryColor,(e.wordColors??[]).map(e=>`${e.word}=${e.color}`).join(`,`),(e.lyricsIcons??[]).join(`,`),e.fontStyle,e.fontFamily??``,(e.fontFamilyStack??[]).join(`,`),String(e.fontWeight??``),e.name??``,e.description??``,e.animationIntensity].join(`|`),Vr={calm:.7,normal:1,chaotic:1.3},Hr={calm:.4,normal:.6,chaotic:.78},Ur=2500,Wr=1e4,Gr=150,Kr=2.5,qr=Math.PI/180,Jr=3e4,Yr=.18,Xr=.32,Zr=new E(1,1,1),Qr=(e,t,n,r)=>e.copy(t).lerp(n,r),$r=e=>[e.renderScale,e.antialias,e.shadows,e.reflections,e.glow,e.adaptive].join(`|`),ei=class n{static async create(e){$(e.signal);let t=new n(e);try{await rt(),$(e.signal);let n=await t.loadScene(f(e.tuning,e.song.seed),e.signal);if($(e.signal),!n)throw new DOMException(`Aborted`,`AbortError`);t.start()}catch(e){throw t.destroy(),e}return t}constructor(e){l(this,`options`,void 0),l(this,`renderer`,void 0),l(this,`scene`,new Ce),l(this,`camera`,new Pt),l(this,`clock`,new It),l(this,`blend`,void 0),l(this,`materials`,void 0),l(this,`skyLights`,void 0),l(this,`sky`,new Er),l(this,`ground`,void 0),l(this,`reflection`,void 0),l(this,`post`,void 0),l(this,`stage`,void 0),l(this,`stageContext`,void 0),l(this,`stageId`,void 0),l(this,`weather`,void 0),l(this,`snow`,Le()),l(this,`environmentTarget`,void 0),l(this,`environment`,void 0),l(this,`look`,void 0),l(this,`environmentDirty`,!0),l(this,`clockTimer`,0),l(this,`fade`,1),l(this,`fadePhase`,`idle`),l(this,`pendingScene`,null),l(this,`holding`,!0),l(this,`songChangedWhileBuilding`,!1),l(this,`lifetime`,new AbortController),l(this,`scratchColor`,new E),l(this,`scratchColorB`,new E),l(this,`lightningTimes`,[]),l(this,`beat`,Ue()),l(this,`kickRings`,new Float32Array(F.ripple.max*2)),l(this,`debugDrumHits`,null),l(this,`degrade`,0),l(this,`renderQuality`,void 0),l(this,`qualityCheckedAt`,0),l(this,`degradeState`,ur()),l(this,`degradeScreen`,``),l(this,`settleUntil`,NaN),l(this,`analysisSeenAt`,-1/0),l(this,`size`,{width:1,height:1}),l(this,`audio`,new et),l(this,`boardTarget`,null),l(this,`chorus`,0),l(this,`signRepaintTimer`,0),l(this,`atmosphere`,{time:0,mistColor:new E,mistAmount:.2,cloudColor:new E,cloudAmount:1,stars:0,haze:0,lightning:0,glowA:new A,glowColorA:new E,glowB:new A,glowColorB:new E,wind:new C}),l(this,`resizeObserver`,void 0),l(this,`raf`,0),l(this,`disposed`,!1),l(this,`paused`,void 0),l(this,`staticMode`,void 0),l(this,`showText`,void 0),l(this,`song`,void 0),l(this,`theme`,void 0),l(this,`tuning`,void 0),l(this,`globalQuality`,void 0),l(this,`themeSignature`,void 0),l(this,`pixelRatio`,void 0),l(this,`wantsFrame`,!0),l(this,`frameTimes`,[]),l(this,`lastFrameAt`,0),l(this,`lastCalls`,0),l(this,`checkedProgramCount`,0),l(this,`lastTriangles`,0),l(this,`onContextLost`,e=>{e.preventDefault(),console.warn(`[Machi] WebGL context lost, rebuilding the runtime`),this.stopLoop(),this.options.onContextLost()}),l(this,`onResize`,e=>{let t=e[0];t&&(this.resize(t.contentRect.width,t.contentRect.height),this.wake())}),l(this,`frame`,e=>{this.raf=0,!(this.disposed||this.holding||this.fadePhase===`building`)&&(this.renderFrame(e),!this.raf&&(!this.clock.paused||this.camera.busy||this.stage.busy||this.wantsFrame||this.environmentMoving||this.fadePhase!==`idle`)&&(this.raf=requestAnimationFrame(this.frame)))}),l(this,`onClockCheck`,()=>{if(this.tuning.timeOfDay!==`auto`||this.disposed)return;let e=Rt(`auto`,new Date);Math.abs(e-this.environmentTarget.daylight)>.001&&this.refreshEnvironmentTarget()}),this.options=e,this.paused=e.paused,this.staticMode=e.staticMode,this.showText=e.showText,this.song=e.song,this.theme=e.theme,this.tuning=e.tuning,this.globalQuality=e.renderQuality,this.themeSignature=Br(e.theme),this.renderQuality=this.resolveQuality(),this.pixelRatio=this.renderQuality.pixelRatio,this.renderer=new Se({antialias:!1,alpha:e.transparent,powerPreference:`high-performance`,stencil:!1}),this.renderer.setPixelRatio(this.pixelRatio),this.renderer.outputColorSpace=ye,this.renderer.toneMapping=7,this.renderer.toneMappingExposure=1,this.renderer.shadowMap.enabled=!0,this.renderer.shadowMap.type=1,this.renderer.shadowMap.autoUpdate=!1,this.renderer.info.autoReset=!1,this.renderer.debug.checkShaderErrors=!1;let t=this.renderer.domElement;t.style.position=`absolute`,t.style.inset=`0`,t.style.width=`100%`,t.style.height=`100%`,t.style.display=`block`,t.style.visibility=`hidden`,t.addEventListener(`webglcontextlost`,this.onContextLost),e.host.appendChild(t);let n=f(e.tuning,e.song.seed);this.blend=new Fe(N(e.theme,e.song.seed,P[n].resolveArt)),this.materials=new Pe(this.blend,this.snow),this.lightningTimes=qe(e.song.lines),this.environmentTarget=this.resolveEnvironmentTarget(),this.environment=Ht(this.environmentTarget),this.look=Gt(this.environment),this.ground=new Yt(this.materials,this.blend,this.snow);let r=this.renderQuality;this.skyLights=new kr(this.blend,r.shadowMapSize),this.scene.add(this.skyLights.group),this.reflection=new Ve(.06,r.reflectionScale||.3),this.ground.uniforms.uReflection.value=this.reflection.target.texture,this.ground.setReflections(r.reflectionScale>0),this.post=new Wn(this.renderer,this.scene,this.camera.camera,r,e.transparent),this.scene.background=e.transparent?null:this.sky.texture,this.camera.onCommit=e=>{var t,n;return(t=(n=this.options).onViewChange)==null?void 0:t.call(n,e,this.stageId)},this.camera.onWake=()=>this.wake(),this.camera.setMotion(e.tuning.motion,e.tuning.motionSpeed),this.resizeObserver=new ResizeObserver(this.onResize),this.resizeObserver.observe(e.host),this.resize(e.host.clientWidth,e.host.clientHeight),this.clock.paused=this.paused||this.staticMode}start(){this.holding=!1,this.reportDegrade(),this.options.previewMode||this.camera.attach(this.renderer.domElement),this.clockTimer=window.setInterval(this.onClockCheck,Jr),this.renderFrame(performance.now()),this.renderer.domElement.style.visibility=``,this.wake()}sceneContent(e=N(this.theme,this.song.seed,P[this.stageId].resolveArt)){return{song:this.song,theme:this.theme,palette:e,font:{stack:i(this.theme),weight:h(this.theme,700)},icons:u(this.theme.lyricsIcons),fallbacks:this.options.fallbackIcons}}mountScene(e){this.buildStage(e),this.fillStage()}async loadScene(e,t=this.lifetime.signal){return this.buildStage(e),await rt(),this.disposed||($(t),this.fillStage(),await rt(),this.disposed)||($(t),this.compilePrograms(),await Ne(this.renderer,t),this.disposed)?!1:(Re(this.renderer),!0)}compilePrograms(){let e=this.camera.camera;it(this.renderer,this.post.sceneTarget,this.scene,e,this.scene,t=>t.layers.test(e.layers)),this.renderQuality.reflectionScale>0&&this.reflection.compile(this.renderer,this.scene),this.post.compile()}buildStage(e){this.stage&&(this.stage.dispose(),this.weather.group.removeFromParent(),this.weather.dispose());let t=P[e],n=N(this.theme,this.song.seed,t.resolveArt);this.blend.setTarget(n,!this.stage||this.staticMode),this.stageId=e,this.songChangedWhileBuilding=!1,this.stageContext={materials:new Pe(this.blend,this.snow,e),blend:this.blend,geometryCache:new Map,song:this.song,previewMode:this.options.previewMode,invalidateShadows:()=>this.skyLights.invalidateShadows()};let r=t.create(this.stageContext);this.stage=r,r.surfaces.road.forEach(e=>{e.material=this.ground.asphalt}),r.surfaces.lot.forEach(e=>{e.material=this.ground.concrete}),this.ground.uniforms.uPuddleOffset.value.set(r.puddles.offset[0],r.puddles.offset[1]),this.ground.uniforms.uPuddleAmount.value=r.puddles.amount,this.scene.add(r.root),this.weather=new Tr(this.stageContext.materials,this.blend,r.weather,this.options.previewMode?{rain:800,splash:160,snow:500}:{rain:2e3,splash:560,snow:1400}),this.scene.add(this.weather.group),Me(this.snow,r.weather.roofs),this.atmosphere.wind.set(Math.sin(r.weather.windYaw),Math.cos(r.weather.windYaw)).multiplyScalar(.06),this.reflection.planeY=r.reflectionPlaneY,this.camera.setFraming(r.framing,this.customView(e))}fillStage(){var e,t;let n=this.stageId;Rr(this,n),(e=(t=this.options).onSceneShown)==null||e.call(t,n),this.stage.setContent(this.sceneContent()),this.boardTarget=null,this.environmentDirty=!0,this.syncColors(),this.skyLights.invalidateShadows(),this.wantsFrame=!0}requestScene(e,t=this.options.previewMode){t&&this.fadePhase!==`building`?(this.pendingScene=null,this.fadePhase=`idle`,this.fade=1,this.mountScene(e),this.compilePrograms()):(this.pendingScene=e,this.fadePhase!==`building`&&(this.fadePhase=`out`,this.wantsFrame=!0,this.wake()))}async switchScene(){try{for(await rt();this.pendingScene&&!this.disposed;){let e=this.pendingScene;if(this.pendingScene=null,!await this.loadScene(e))return}}catch(e){if(this.disposed)return;console.warn(`[Machi] scene switch failed`,e),this.pendingScene=null}if(!this.disposed){if(this.songChangedWhileBuilding){this.songChangedWhileBuilding=!1;let e=N(this.theme,this.song.seed,P[this.stageId].resolveArt);this.blend.setTarget(e,this.staticMode),this.stage.swapSong(this.song,this.sceneContent(e)),this.boardTarget=null}this.fadePhase=`in`,this.wantsFrame=!0,this.wake()}}stepFade(e){let t=Math.min(e,1/30);this.fadePhase===`out`?(this.fade=Math.max(0,this.fade-t/Yr),this.fade===0&&(this.pendingScene?(this.fadePhase=`building`,this.switchScene()):this.fadePhase=`in`)):this.fadePhase===`in`&&(this.fade=Math.min(1,this.fade+t/Xr),this.fade===1&&(this.fadePhase=`idle`))}customView(e){return this.tuning.camera===`custom`?this.tuning.views[e]:null}get targetSceneId(){return this.pendingScene??this.stageId}resize(e,t){let n=Math.max(1,Math.round(e)),r=Math.max(1,Math.round(t));this.size={width:n,height:r},this.renderer.setSize(n,r,!1),this.camera.setAspect(n,r),this.post.setSize(),this.reflection.setSize(n*this.pixelRatio,r*this.pixelRatio),this.wantsFrame=!0}resolveQuality(e=this.degrade){return mr(this.tuning.quality,{degrade:e,devicePixelRatio:window.devicePixelRatio||1,previewMode:this.options.previewMode,global:this.globalQuality})}applyQuality(){let e=this.resolveQuality();this.renderQuality=e,this.pixelRatio=e.pixelRatio,this.renderer.setPixelRatio(e.pixelRatio),e.reflectionScale>0&&this.reflection.setScale(e.reflectionScale,this.size.width*e.pixelRatio,this.size.height*e.pixelRatio),this.ground.setReflections(e.reflectionScale>0),this.skyLights.setShadowMapSize(e.shadowMapSize),this.post.setQuality(e),this.resize(this.size.width,this.size.height),this.frameTimes.length=0,this.degradeState={...this.degradeState,slowChecks:0},this.settleUntil=performance.now()+Wr,this.reportDegrade(),this.wake()}adaptQuality(e){if(this.options.previewMode||!this.tuning.quality.adaptive)return;if(ot(e)&&(this.analysisSeenAt=e),Number.isNaN(this.settleUntil)&&(this.settleUntil=e+Wr),e<this.settleUntil||this.clock.paused||document.visibilityState!==`visible`||e-this.analysisSeenAt<Ur){this.frameTimes.length=0,this.degradeState.slowChecks!==0&&(this.degradeState={...this.degradeState,slowChecks:0}),this.qualityCheckedAt=e;return}if(e-this.qualityCheckedAt<Ur||this.frameTimes.length<60)return;this.qualityCheckedAt=e;let{screen:t}=window,n=p.getState().visualizerFrameRate,r=`${t.width}x${t.height}@${window.devicePixelRatio}:${t.availLeft??0},${t.availTop??0}|${n}`;if(r!==this.degradeScreen){let e=this.degradeScreen!==``;if(this.degradeScreen=r,this.degradeState=ur(),e){this.frameTimes.length=0;return}}let{state:i,degrade:a,average:o,threshold:s}=fr(this.degradeState,this.frameTimes);this.degradeState=i,a&&(this.resolveQuality(this.degrade+1).degrade<=this.renderQuality.degrade||(this.degrade+=1,this.applyQuality(),console.info(`[Machi] frame time ${o.toFixed(1)} ms (threshold ${s.toFixed(1)} ms), degraded ${this.degrade} step(s)`)))}applyEnvironmentColors(){let{daylight:e,snowCover:t}=this.environment,{overcast:n}=this.look,r=this.scratchColor,i=this.scratchColorB,a=H.dusk;[`skyTop`,`skyBottom`,`hemiSky`,`hemiGround`,`moon`].forEach(o=>{e<=a?Qr(r,this.blend.raw(o),this.blend.raw(`${o}Dusk`),e/a):Qr(r,this.blend.raw(`${o}Dusk`),this.blend.raw(`${o}Day`),(e-a)/(1-a));let s=r.r*.2126+r.g*.7152+r.b*.0722;i.setRGB(s,s,s).multiplyScalar(o===`moon`?1:.9+.35*e),r.lerp(i,n*(o===`moon`?.45:.7)),o===`hemiGround`&&r.lerp(i.setRGB(.55,.6,.7).multiplyScalar(.35+.65*e),t*.5),this.blend.setDerived(o,r)})}syncColors(){this.applyEnvironmentColors(),this.materials.syncColors(),this.skyLights.sync(),this.sky.paint(this.blend.get(`skyTop`),this.blend.get(`skyBottom`)),this.ground.syncColors(),this.weather.syncColors(),this.stage.syncColors()}wake(){this.disposed||this.raf||this.holding||this.fadePhase===`building`||(this.clock.resync(),this.raf=requestAnimationFrame(this.frame))}stopLoop(){this.raf&&cancelAnimationFrame(this.raf),this.raf=0}renderFrame(e){var t;if(this.clock.tick(e),this.wantsFrame=!1,this.lastFrameAt>0){let t=e-this.lastFrameAt;t>0&&t<100&&(this.frameTimes.push(t),this.frameTimes.length>120&&this.frameTimes.shift())}this.lastFrameAt=e,this.stepFade(this.clock.realDelta),this.camera.update(this.clock.realDelta,this.clock.delta),this.stepEnvironment(this.clock.realDelta),(this.blend.step(this.clock.realDelta)||this.environmentDirty)&&(this.environmentDirty=!1,this.syncColors(),this.wantsFrame=!0),this.direct(),this.renderer.info.reset(),this.skyLights.moon.shadow.needsUpdate&&(this.renderer.shadowMap.needsUpdate=!0);let n=this.camera.camera;this.environment.wetness>.02&&this.renderQuality.reflectionScale>0&&(this.reflection.render(this.renderer,this.scene,n),this.ground.uniforms.uReflectMatrix.value.copy(this.reflection.textureMatrix));let r=(n.top-n.bottom)/n.zoom/Math.max(1,this.size.height*this.pixelRatio),i=n.zoom/this.camera.defaultView.zoom;this.post.render(r,this.camera.focusDistance,this.atmosphere,{focus:this.focusDepth(),...Kn(this.tuning,i),aberration:.014,vignette:.55,grain:.032,fade:this.fade}),this.adaptQuality(e);let a=((t=this.renderer.info.programs)==null?void 0:t.length)??0;a!==this.checkedProgramCount&&(this.checkedProgramCount=a,Re(this.renderer)),this.lastCalls=this.renderer.info.render.calls,this.lastTriangles=this.renderer.info.render.triangles,this.camera.rendered()}resolveEnvironmentTarget(){return Vt(Rt(this.tuning.timeOfDay,new Date),Bt(this.tuning.weather,this.song.seed))}refreshEnvironmentTarget(e=this.staticMode){this.environmentTarget=this.resolveEnvironmentTarget(),e&&(this.environment=Ht(this.environmentTarget),this.look=Gt(this.environment),this.skyLights.invalidateShadows()),this.environmentDirty=!0,this.wantsFrame=!0,this.wake()}stepEnvironment(e){let t=Ut(this.environment,this.environmentTarget,Math.min(e,.1));Wt(t,this.environment)||(this.environment=t,this.look=Gt(t),this.environmentDirty=!0,t.daylight===this.environmentTarget.daylight&&this.skyLights.settleShadows())}get environmentMoving(){let e=this.environmentTarget,t=this.environment;return t.daylight!==e.daylight||t.rain!==e.rain||t.snow!==e.snow||t.fog!==e.fog||t.wetness!==Math.max(e.rain,e.fog*.35)||t.snowCover!==e.snow}direct(){let e=this.options.currentTime.get(),t=this.stepBeat(e),n=this.song.lines,r=this.showText?Be(n,e):{kind:`card`},i=!Xe(this.boardTarget,r),a=null;if(i)this.boardTarget=r,this.wantsFrame=!0;else if(r.kind===`line`&&!this.clock.paused){let t=n[r.index+1];t&&t.startTime-e<Kr&&(a={kind:`line`,index:r.index+1})}let o=Qe(n,r);this.chorus+=(o-this.chorus)*(1-Math.exp(-this.clock.delta*2.5)),this.staticMode&&(this.chorus=o);let s=this.clock.paused?this.audio.step(0,0):this.audio.step(this.options.audioPower.get(),this.clock.delta),c=this.staticMode?1:tt(this.clock.elapsed,this.song.seed),l=Vr[this.theme.animationIntensity]??1,u=this.environment,d=this.look,f=u.rain*(.62+.22*s+.12*this.chorus)*l,p=this.camera.camera,m=this.size.height*this.pixelRatio/((p.top-p.bottom)/p.zoom);this.weather.update({time:this.clock.elapsed,rain:f,snow:u.snow*(.75+.25*l),wetness:u.wetness,glint:1-.9*u.daylight,pixelsPerUnit:m});let h=this.staticMode||u.rain<.5?0:He(this.lightningTimes,e)*u.rain;this.skyLights.update({daylight:u.daylight,sunIntensity:d.sunIntensity,hemiIntensity:d.hemiIntensity,flash:h}),this.post.setGlow(d.bloom*t.bloom,d.streaks);let g=this.atmosphere;g.lightning=h,g.time=this.clock.elapsed;let _=this.blend.get(`skyBottom`);g.mistColor.copy(_).multiplyScalar(1.35-.4*u.daylight),g.mistAmount=d.mist+.06*Math.min(1,f),Qr(this.scratchColor,_,this.blend.get(`moon`),.25).multiplyScalar(.7),this.scratchColorB.copy(_).lerp(Zr,.55-.25*d.overcast).multiplyScalar(.55),g.cloudColor.copy(this.scratchColor).lerp(this.scratchColorB,u.daylight),g.cloudAmount=d.clouds,g.stars=d.stars,g.haze=d.haze,this.ground.uniforms.uTime.value=this.clock.elapsed,this.ground.uniforms.uRain.value=u.rain>.02?Math.min(1,.45+.5*f):0,this.ground.uniforms.uWet.value=u.wetness,this.snow.uMachiSnow.value=u.snowCover,this.snow.uMachiWet.value=u.wetness,this.snow.uMachiViewUp.value.set(0,1,0).transformDirection(p.matrixWorldInverse),this.stage.direct({songTime:e,ambientTime:this.clock.elapsed,delta:this.clock.delta,staticMode:this.staticMode,immediate:this.staticMode||this.clock.paused,showText:this.showText,seed:this.song.seed,lines:n,target:r,targetChanged:i,preheat:a,chorus:this.chorus,audio:s,flicker:c,rain:f,trafficChance:Hr[this.theme.animationIntensity]??.6,environment:u,look:d,pixelsPerUnit:m,atmosphere:g,beat:t})}stepBeat(n){let i=Ze(this.beat),l=this.clock.paused,u=this.stage.focusPoint;if(!e(p.getState().smartBeat))return Ke(null,0,0,this.kickRings),this.ground.setKicks(u.x,u.z,this.kickRings),l||!this.tuning.simulatedBeat||(nt(this.clock.elapsed,1,i),at(this.clock.elapsed,1,i)),i;let d=l?0:a(t.machiNeonPulse),f=l?0:a(t.machiDrumRipple),m=l?0:a(t.machiScreenFlash),h=r(),g=h.time??n;d>0&&c()&&Ge(s(),g,d,o(),i);let _=null;return(f>0||m>0)&&(_=We(this.debugDrumHits??je(h.key),g)),i.thump=Ke(_,g,f,this.kickRings)*(1-$e(this.environment.wetness)),ze(_,g,m,i),this.ground.setKicks(u.x,u.z,this.kickRings),i}repaintSigns(){window.clearTimeout(this.signRepaintTimer),this.signRepaintTimer=0,this.stage.setContent(this.sceneContent()),this.boardTarget=null,this.wantsFrame=!0}swapSong(e){let t=e.seed!==this.song.seed;this.song=e,this.lightningTimes=qe(e.lines),this.refreshEnvironmentTarget();let n=f(this.tuning,e.seed);if(n!==this.targetSceneId||t&&this.stage.rebuildsForSeed)this.requestScene(n);else if(this.fadePhase===`building`)this.songChangedWhileBuilding=!0;else if(!this.pendingScene){let t=N(this.theme,e.seed,P[n].resolveArt);this.blend.setTarget(t,this.staticMode),this.stage.swapSong(e,this.sceneContent(t)),this.boardTarget=null}this.wantsFrame=!0,this.wake()}setTheme(e){let t=Br(e);this.theme=e,t!==this.themeSignature&&(this.themeSignature=t,this.blend.setTarget(N(e,this.song.seed,P[this.stageId].resolveArt),this.staticMode),this.staticMode&&this.syncColors(),window.clearTimeout(this.signRepaintTimer),this.signRepaintTimer=window.setTimeout(()=>{this.disposed||(this.repaintSigns(),this.wake())},Gr),this.wake())}focusDepth(){let e=this.tuning;if(e.focus===`lyrics`)return this.camera.depthOf(this.stage.focusPoint);let t=this.camera.focusDistance;return e.focus===`manual`?t+e.focusOffset:t}setTuning(e){let t=this.tuning;if(t!==e){if(this.tuning=e,t.scene!==e.scene){let t=f(e,this.song.seed);t!==this.targetSceneId&&this.requestScene(t)}(t.timeOfDay!==e.timeOfDay||t.weather!==e.weather)&&this.refreshEnvironmentTarget(),this.camera.setCustom(this.customView(this.stageId)),this.camera.setMotion(e.motion,e.motionSpeed),$r(t.quality)!==$r(e.quality)&&(this.degrade=0,this.degradeState={...this.degradeState,degradedAverage:0},this.applyQuality()),this.wantsFrame=!0,this.wake()}}setRenderQuality(e){let t=this.globalQuality;if(t.scale===e.scale&&t.antialias===e.antialias)return;this.globalQuality=e;let{renderScale:n,antialias:r}=this.tuning.quality;(n===`global`||r===`global`)&&(this.degrade=0,this.degradeState={...this.degradeState,degradedAverage:0},this.applyQuality())}reportDegrade(){this.options.previewMode||Nr(this,this.renderQuality.degrade)}setPaused(e){this.paused=e,this.clock.paused=this.paused||this.staticMode,this.wake()}setStaticMode(e){this.staticMode=e,e&&this.refreshEnvironmentTarget(!0),this.clock.paused=this.paused||this.staticMode,this.wake()}setShowText(e){this.showText!==e&&(this.showText=e,this.boardTarget=null,this.wantsFrame=!0,this.wake())}renderOnce(){this.wantsFrame=!0,this.wake()}installDebugHook(){window.__machiDebug={setView:(e,t,n)=>{this.camera.placeAt({azimuth:e*qr,elevation:t*qr,zoom:n??this.camera.defaultView.zoom}),this.renderFrame(performance.now())},resetView:()=>{this.camera.placeAtRest(),this.renderFrame(performance.now())},cameraOffset:()=>this.camera.offset(),renderAt:(e,t)=>{this.options.currentTime.set(e),t!==void 0&&(this.clock.elapsed=t),this.renderFrame(performance.now())},nextCar:e=>{var t,n;return((t=(n=this.stage).nextCar)==null?void 0:t.call(n,e,this.song.seed,Hr[this.theme.animationIntensity]??.6))??null},setTuning:(e,t=!1)=>{let n=f({...this.tuning,...e},this.song.seed);!t&&n!==this.targetSceneId&&this.requestScene(n,!0),this.setTuning({...this.tuning,...e}),t||this.refreshEnvironmentTarget(!0),this.renderFrame(performance.now())},environment:()=>({...this.environment}),setDrumHits:e=>{this.debugDrumHits=e,this.renderFrame(performance.now())},stats:()=>{var e;let t=this.frameTimes.length?this.frameTimes.reduce((e,t)=>e+t,0)/this.frameTimes.length:0;return{scene:this.stageId,daylight:Math.round(this.environment.daylight*100)/100,weather:Bt(this.tuning.weather,this.song.seed),calls:this.lastCalls,triangles:this.lastTriangles,geometries:this.renderer.info.memory.geometries,textures:this.renderer.info.memory.textures,programs:((e=this.renderer.info.programs)==null?void 0:e.length)??0,frameMs:Math.round(t*100)/100,pixelRatio:this.pixelRatio,antialias:this.renderQuality.antialias,samples:this.renderQuality.samples,degrade:this.renderQuality.degrade,showText:+!!this.showText}},runtime:this}}destroy(){var e,t,n;if(this.disposed)return;this.disposed=!0,this.lifetime.abort(),this.stopLoop(),window.clearTimeout(this.signRepaintTimer),window.clearInterval(this.clockTimer),this.resizeObserver.disconnect(),this.camera.dispose(),zr(this),Pr(this);let r=this.renderer.domElement;r.removeEventListener(`webglcontextlost`,this.onContextLost),(e=this.stage)==null||e.dispose(),(t=this.weather)==null||t.dispose(),this.materials.dispose(),this.skyLights.dispose(),this.reflection.dispose(),this.post.dispose(),this.sky.dispose(),this.renderer.dispose(),this.renderer.forceContextLoss(),r.remove(),((n=window.__machiDebug)==null?void 0:n.runtime)===this&&delete window.__machiDebug}};export{ei as MachiRuntime};