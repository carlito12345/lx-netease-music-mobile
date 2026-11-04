import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg'

// Vector reconstruction of the reference's empty-cover record; no bitmap fixture.
export default function RecordArtwork({ size, square = false }: { size: number, square?: boolean }) {
  return <Svg width={size} height={size} viewBox="0 0 400 400" accessibilityLabel="唱片封面">
    <Defs><LinearGradient id="vinyl" x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor="#10171b" /><Stop offset="0.45" stopColor="#20272b" /><Stop offset="0.58" stopColor="#141a1d" /><Stop offset="1" stopColor="#30383c" /></LinearGradient></Defs>
    {square && <Rect width="400" height="400" rx="18" fill="#222628" />}
    <Circle cx="200" cy="207" r="163" fill="#0c1012" />
    <Circle cx="200" cy="200" r="162" fill="url(#vinyl)" stroke="#30383d" strokeWidth="1.4" />
    {Array.from({ length: 20 }, (_, index) => <Circle key={index} cx="200" cy="200" r={58 + index * 5} fill="none" stroke="#89979e" strokeOpacity="0.07" strokeWidth="0.65" />)}
    <Circle cx="200" cy="200" r="45" fill="#605b6d" /><Circle cx="200" cy="200" r="35" fill="none" stroke="#9e97aa" strokeOpacity="0.15" /><Circle cx="200" cy="200" r="5.6" fill="#101719" />
  </Svg>
}
