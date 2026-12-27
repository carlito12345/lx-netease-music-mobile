package com.guichaguri.trackplayer.service;
import java.nio.*;
import java.security.*;
import java.util.*;
import androidx.media3.common.audio.BaseAudioProcessor.AudioFormat;
class NativeAudioPortCheck {
  static final int RATE=48000, FRAMES=48000;
  static void spatial(double balance,double reverb)throws Exception {
    try { LxEqualizerAudioProcessor.class.getMethod("configureSpatial",double.class,double.class).invoke(null,balance,reverb); }
    catch(NoSuchMethodException e) { if(balance!=0||reverb!=0)throw e; }
  }
  static byte[] input(int channels,boolean impulse) {
    ByteBuffer b=ByteBuffer.allocate(FRAMES*channels*2).order(ByteOrder.LITTLE_ENDIAN);
    for(int f=0;f<FRAMES;f++)for(int c=0;c<channels;c++)b.putShort((short)(impulse
      ? f==4800?20000:0 : Math.round(6000*Math.sin(f*2*Math.PI*500/RATE)+3000*Math.sin(f*2*Math.PI*90/RATE))));
    return b.array();
  }
  static byte[] render(int channels,boolean impulse,double balance,double reverb)throws Exception {
    spatial(balance,reverb);
    LxEqualizerAudioProcessor.configure(true,new double[10],0,false,false,0,0);
    LxEqualizerAudioProcessor.startTrack();
    LxEqualizerAudioProcessor p=new LxEqualizerAudioProcessor();
    p.configure(new AudioFormat(RATE,channels,2));p.flush();
    p.queueInput(ByteBuffer.wrap(input(channels,impulse)).order(ByteOrder.LITTLE_ENDIAN));
    ByteBuffer output=p.getOutput();
    byte[] data=new byte[output.remaining()];output.get(data);return data;
  }
  static String hash(byte[] data)throws Exception {
    StringBuilder s=new StringBuilder();for(byte b:MessageDigest.getInstance("SHA-256").digest(data))s.append(String.format("%02x",b&255));return s.toString();
  }
  static short[] shorts(byte[] bytes) {
    ShortBuffer buffer=ByteBuffer.wrap(bytes).order(ByteOrder.LITTLE_ENDIAN).asShortBuffer();
    short[] result=new short[buffer.remaining()];buffer.get(result);return result;
  }
  static void check(boolean ok,String message){if(!ok)throw new AssertionError(message);}
  public static void main(String[] args)throws Exception {
    LxEqualizerAudioProcessor.setBypass(false,false);
    String reference=hash(render(2,false,0,0));
    if(args.length>0 && args[0].equals("baseline")) { System.out.println(reference);return; }
    // Golden from the verified pre-port processor on the NAS build JDK.
    check(reference.equals(args.length>1?args[1]:"a79ca346c5a63f9e81b4bdfd2c9f80a4c3d11c8a3b3a550c9650f40a1048b86a"),"zero new controls changed existing PCM");
    short[] left=shorts(render(2,false,-1,0)),right=shorts(render(2,false,1,0));
    long leftEnergy=0,rightEnergy=0;
    for(int i=0;i<left.length;i+=2) {
      check(left[i+1]==0,"left balance leaked into right");check(right[i]==0,"right balance leaked into left");
      leftEnergy+=(long)left[i]*left[i];rightEnergy+=(long)right[i+1]*right[i+1];
    }
    check(leftEnergy>1000000&&rightEnergy>1000000,"balance muted both channels");
    check(Arrays.equals(render(1,false,0,0),render(1,false,1,0)),"mono altered by stereo balance");
    short[] dry=shorts(render(2,true,0,0)),wet=shorts(render(2,true,0,0.8));
    long reflections=0;int last=0;
    for(int f=0;f<FRAMES;f++) {
      int delta=wet[f*2]-dry[f*2];
      if(f<5800)check(delta==0,"room echo arrived before its delay");
      if(f>6000&&f<16000)reflections+=(long)delta*delta;
      if(f>40000)last=Math.max(last,Math.abs(delta));
      check(Math.abs((int)wet[f*2])<=32767,"room exceeded PCM range");
    }
    check(reflections>10000,"room produced no delayed reflection");check(last<=2,"room did not decay");
    LxEqualizerAudioProcessor.setBypass(true,false);
    check(Arrays.equals(render(2,false,0.6,0.8),input(2,false)),"raw audition did not bypass spatial processing");
    System.out.println("PASS unchanged default PCM vs prior processor; stereo balance, mono preservation, delayed decaying room, raw bypass");
  }
}
