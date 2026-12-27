package com.guichaguri.trackplayer.service;
import java.nio.*;
import androidx.media3.common.audio.BaseAudioProcessor.AudioFormat;

class NativeEqSwitchCheck {
  public static void main(String[] args) throws Exception {
    for (int rate : new int[]{44100,48000,96000}) for (int channels : new int[]{1,2}) {
      LxEqualizerAudioProcessor.configure(false,new double[10],0,false,false);
      LxEqualizerAudioProcessor.configureSpatial(0,0);
      LxEqualizerAudioProcessor.setBypass(false,false);
      LxEqualizerAudioProcessor processor=new LxEqualizerAudioProcessor();processor.configure(new AudioFormat(rate,channels,2));processor.flush();
      int block=rate/1000,last=1000,maxJump=0,frames=0;
      for(int ms=0;ms<180;ms++) {
        if(ms==5) LxEqualizerAudioProcessor.configure(false,new double[10],6,false,false);
        if(ms==10) LxEqualizerAudioProcessor.configure(false,new double[10],-6,false,false);
        if(ms==15) LxEqualizerAudioProcessor.configure(false,new double[10],0,false,false);
        ByteBuffer input=ByteBuffer.allocate(block*channels*2).order(ByteOrder.LITTLE_ENDIAN);
        for(int i=0;i<block*channels;i++)input.putShort((short)1000);input.flip();processor.queueInput(input);
        ByteBuffer output=processor.getOutput().order(ByteOrder.LITTLE_ENDIAN);
        if(output.remaining()!=block*channels*2)throw new AssertionError("EQ changed frame count");
        for(int f=0;f<block;f++)for(int ch=0;ch<channels;ch++) {
          int sample=output.getShort();if(ch==0){maxJump=Math.max(maxJump,Math.abs(sample-last));last=sample;}
          if(ms>120 && sample!=1000)throw new AssertionError("Latest flat setting did not settle to exact PCM");
        }
        frames+=block;
      }
      if(maxJump>80)throw new AssertionError("EQ switching made an abrupt jump: "+maxJump);
      if(frames!=block*180)throw new AssertionError("EQ lost frames");
    }
    System.out.println("PASS rapid EQ changes: bounded transition, latest setting, exact dry PCM, mono/stereo and three sample rates");
  }
}
