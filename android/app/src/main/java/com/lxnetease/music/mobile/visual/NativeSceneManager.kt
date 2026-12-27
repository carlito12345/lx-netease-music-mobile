package com.lxnetease.music.mobile.visual

import com.facebook.react.uimanager.*
import com.facebook.react.uimanager.annotations.ReactProp
import org.json.JSONObject

class NativeSceneManager:SimpleViewManager<NativeSceneView>() {
    override fun getName()="LXNativeVisual"
    override fun createViewInstance(context:ThemedReactContext)=NativeSceneView(context)
    @ReactProp(name="configuration") fun configuration(view:NativeSceneView,value:String?) { if(value!=null) view.configure(JSONObject(value)) }
    @ReactProp(name="track") fun track(view:NativeSceneView,value:String?) { if(value!=null) view.updateTrack(JSONObject(value)) }
    @ReactProp(name="active",defaultBoolean=false) fun active(view:NativeSceneView,value:Boolean)=view.setActive(value)
    override fun onDropViewInstance(view:NativeSceneView) { view.close(); super.onDropViewInstance(view) }
}
