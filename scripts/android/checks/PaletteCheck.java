import com.lxnetease.music.mobile.glshader.CoverPalette;
class PaletteCheck {
  public static void main(String[] args) {
    float[] black=CoverPalette.lab(0xff000000),white=CoverPalette.lab(0xffffffff),red=CoverPalette.lab(0xffff0000);
    if(Math.abs(black[0])>0.0001 || Math.abs(white[0]-1)>0.0001 || Math.abs(white[1])>0.0001 || Math.abs(white[2])>0.0001) throw new AssertionError("OkLab neutral calibration");
    if(Math.abs(red[0]-0.6279554)>0.0001 || Math.abs(red[1]-0.2248631)>0.0001) throw new AssertionError("sRGB must be linearised before OkLab");
    int[] pixels=new int[4096]; java.util.Arrays.fill(pixels,0xffff0000);
    float[] colors=CoverPalette.fromPixels(pixels);
    for(int i=0;i<12;i++) if(!Float.isFinite(colors[i]) || Math.abs(colors[i]-red[i%3])>0.0001) throw new AssertionError("monochrome palette");
    for(float value:CoverPalette.fromPixels(new int[]{0,0})) if(!Float.isFinite(value)) throw new AssertionError("transparent fallback");
    int[] mixed={0xffff0000,0xff00ff00,0xff0000ff,0xffffffff};
    if(CoverPalette.fromPixels(mixed).length!=12) throw new AssertionError("four colours");
    System.out.println("PASS native OkLab calibration, monochrome artwork, transparent fallback, four-colour output");
  }
}
