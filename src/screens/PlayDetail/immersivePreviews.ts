import { type ImageSourcePropType } from 'react-native'

// Still frames from the bundled renderers, captured with the local lyric fixture.
export const EFFECT_PREVIEWS: Record<string, ImageSourcePropType> = {
  'folia:cadenza': require('@/resources/immersive-previews/folia-cadenza.jpg'),
  'folia:cappella': require('@/resources/immersive-previews/folia-cappella.jpg'),
  'folia:claddagh': require('@/resources/immersive-previews/folia-claddagh.jpg'),
  'folia:classic': require('@/resources/immersive-previews/folia-classic.jpg'),
  'folia:diorama': require('@/resources/immersive-previews/folia-diorama.jpg'),
  'folia:fume': require('@/resources/immersive-previews/folia-fume.jpg'),
  'folia:hanabi': require('@/resources/immersive-previews/folia-hanabi.jpg'),
  'folia:lumiere': require('@/resources/immersive-previews/folia-lumiere.jpg'),
  'folia:machi': require('@/resources/immersive-previews/folia-machi.jpg'),
  'folia:monet': require('@/resources/immersive-previews/folia-monet.jpg'),
  'folia:nebbia': require('@/resources/immersive-previews/folia-nebbia.jpg'),
  'folia:partita': require('@/resources/immersive-previews/folia-partita.jpg'),
  'folia:pendolo': require('@/resources/immersive-previews/folia-pendolo.jpg'),
  'folia:sonnet': require('@/resources/immersive-previews/folia-sonnet.jpg'),
  'folia:still': require('@/resources/immersive-previews/folia-still.jpg'),
  'folia:tempera': require('@/resources/immersive-previews/folia-tempera.jpg'),
  'folia:tilt': require('@/resources/immersive-previews/folia-tilt.jpg'),
  'mineradio:emily_cover': require('@/resources/immersive-previews/mineradio-emily_cover.jpg'),
  'mineradio:planet': require('@/resources/immersive-previews/mineradio-planet.jpg'),
  'mineradio:skull': require('@/resources/immersive-previews/mineradio-skull.jpg'),
  'mineradio:sonic_topography': require('@/resources/immersive-previews/mineradio-sonic_topography.jpg'),
  'mineradio:sonic_workshop': require('@/resources/immersive-previews/mineradio-sonic_workshop.jpg'),
  'mineradio:star_river': require('@/resources/immersive-previews/mineradio-star_river.jpg'),
  'mineradio:tunnel': require('@/resources/immersive-previews/mineradio-tunnel.jpg'),
  'mineradio:vinyl': require('@/resources/immersive-previews/mineradio-vinyl.jpg'),
  'mineradio:void': require('@/resources/immersive-previews/mineradio-void.jpg'),
}

export const FOLIA_BACKGROUND_PREVIEWS: Record<string, ImageSourcePropType> = {
  latent: require('@/resources/immersive-previews/folia-classic-latent.jpg'),
  monet: require('@/resources/immersive-previews/folia-classic-monet.jpg'),
  nomand: require('@/resources/immersive-previews/folia-classic-nomand.jpg'),
  sora: require('@/resources/immersive-previews/folia-classic-sora.jpg'),
  common: EFFECT_PREVIEWS['folia:classic'],
}
