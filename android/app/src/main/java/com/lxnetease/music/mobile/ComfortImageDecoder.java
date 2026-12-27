package com.lxnetease.music.mobile;

import android.graphics.Bitmap;
import com.facebook.imageformat.DefaultImageFormats;
import com.facebook.imageformat.ImageFormat;
import com.facebook.imagepipeline.core.ImagePipelineConfig;
import com.facebook.imagepipeline.core.ImagePipelineFactory;
import com.facebook.imagepipeline.decoder.DefaultImageDecoder;
import com.facebook.imagepipeline.decoder.ImageDecoder;
import com.facebook.imagepipeline.decoder.ImageDecoderConfig;
import com.facebook.imagepipeline.image.CloseableImage;
import com.facebook.imagepipeline.image.CloseableStaticBitmap;
import com.facebook.react.bridge.ReactContext;
import com.facebook.react.modules.fresco.FrescoModule;

final class ComfortImageDecoder {
    private ComfortImageDecoder() {}

    // 复用 Fresco 静态解码器（MIT）；位图按像素绘制，圆角缩放与应用 DPI 保持一致。
    static ImagePipelineConfig configuration(ReactContext context) {
        ImageDecoder decoder = (image, length, quality, options) -> {
            DefaultImageDecoder delegate = new DefaultImageDecoder(null, null,
                    ImagePipelineFactory.getInstance().getPlatformDecoder());
            CloseableImage decoded = delegate.decode(image, length, quality, options);
            if (decoded instanceof CloseableStaticBitmap) {
                ((CloseableStaticBitmap) decoded).getUnderlyingBitmap().setDensity(Bitmap.DENSITY_NONE);
            }
            return decoded;
        };
        ImageDecoderConfig.Builder formats = ImageDecoderConfig.newBuilder();
        for (ImageFormat format : new ImageFormat[] { DefaultImageFormats.JPEG, DefaultImageFormats.PNG,
                DefaultImageFormats.WEBP_SIMPLE, DefaultImageFormats.WEBP_LOSSLESS,
                DefaultImageFormats.WEBP_EXTENDED, DefaultImageFormats.WEBP_EXTENDED_WITH_ALPHA }) {
            formats.overrideDecoder(format, decoder);
        }
        return FrescoModule.getDefaultConfigBuilder(context).setDownsampleEnabled(true).setImageDecoderConfig(formats.build()).build();
    }
}
