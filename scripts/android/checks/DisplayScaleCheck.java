package com.lxnetease.music.mobile;
class DisplayScaleCheck {
  public static void main(String[] args) {
    if(ComfortDisplay.densityFor(181,1440,1)!=320)throw new AssertionError("default canvas changed");
    if(ComfortDisplay.densityFor(181,1440,1.15f)!=368)throw new AssertionError("app scale");
    if(ComfortDisplay.densityFor(420,1080,1)!=420)throw new AssertionError("phone default");
    for(double v:new double[]{0.85,1,1.15,1.3})if(!ComfortDisplay.validScale(v))throw new AssertionError("valid scale");
    for(double v:new double[]{0,0.84,1.31,Double.NaN,Double.POSITIVE_INFINITY})if(ComfortDisplay.validScale(v))throw new AssertionError("invalid scale");
    System.out.println("PASS app-local density, default canvas compatibility, scale bounds");
  }
}
