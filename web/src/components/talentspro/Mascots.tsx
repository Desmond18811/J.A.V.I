import type { CSSProperties, FC } from 'react';

/** The J.A.V.I characters: colourful blobs with two white eyes, scattered behind the dashboard. */

type Shape = 'cloud' | 'drop' | 'round';

const BODY: Record<Shape, JSX.Element> = {
  // Four lobes around a centre.
  cloud: (
    <g>
      <circle cx="50" cy="28" r="24" />
      <circle cx="72" cy="50" r="24" />
      <circle cx="50" cy="72" r="24" />
      <circle cx="28" cy="50" r="24" />
      <circle cx="50" cy="50" r="26" />
    </g>
  ),
  // A soft, rounded drop.
  drop: <path d="M54 6C70 7 94 44 93 66C92 86 74 95 50 94C25 93 7 84 8 64C9 44 37 5 54 6Z" />,
  // A plump blob.
  round: <path d="M52 4C80 4 98 26 96 54C94 82 72 98 46 96C20 94 2 76 4 48C6 22 26 4 52 4Z" />,
};

/** `eyes` places the face (0..100 of the body) so a character half off screen still looks out at you. */
export const Mascot: FC<{ shape: Shape; color: string; size: number; tilt?: number; eyes?: [number, number]; style?: CSSProperties; className?: string }> = ({
  shape,
  color,
  size,
  tilt = 0,
  eyes = [50, 47],
  style,
  className,
}) => (
  <svg viewBox="0 0 100 100" width={size} height={size} aria-hidden="true" className={className} style={{ position: 'absolute', overflow: 'visible', ...style }}>
    <g transform={`rotate(${tilt} 50 50)`} fill={color}>
      {BODY[shape]}
    </g>
    {/* Eyes: two white capsules, slightly tilted like the reference characters. */}
    <g fill="#fff" transform={`rotate(-18 ${eyes[0]} ${eyes[1]})`}>
      <rect x={eyes[0] - 13} y={eyes[1] - 11} width="9" height="22" rx="4.5" />
      <rect x={eyes[0] + 4} y={eyes[1] - 11} width="9" height="22" rx="4.5" />
    </g>
  </svg>
);

/** Background layer: big characters half off the edges, small ones in the gaps. Never blocks clicks. */
export const Mascots: FC = () => (
  <div className="tp-mascots" aria-hidden="true">
    {/* Big ones peek in from the edges, clear of the top bar and the rail; their faces sit on the visible side. */}
    <Mascot shape="round" color="#2F6BF0" size={250} tilt={-8} eyes={[24, 48]} style={{ top: '34%', right: -165 }} className="tp-mascot-big" />
    <Mascot shape="cloud" color="#17191F" size={300} tilt={12} eyes={[52, 22]} style={{ bottom: -205, left: '16%' }} className="tp-mascot-big" />
    <Mascot shape="round" color="#F0642B" size={250} tilt={10} eyes={[32, 26]} style={{ bottom: -150, right: -95 }} className="tp-mascot-big" />
    {/* Small ones sit in gaps: under the top bar, beside the rail, at the edges. */}
    <Mascot shape="drop" color="#F39A2B" size={58} tilt={-14} style={{ top: 92, right: '24%' }} className="tp-mascot-float" />
    <Mascot shape="cloud" color="#7B5CF0" size={54} tilt={8} style={{ bottom: 170, left: 86 }} className="tp-mascot-float tp-mascot-slow" />
    <Mascot shape="drop" color="#E5484D" size={52} tilt={18} style={{ top: '16%', right: 8 }} className="tp-mascot-float" />
    <Mascot shape="cloud" color="#2FA88A" size={54} tilt={-6} style={{ bottom: 22, left: '54%' }} className="tp-mascot-float tp-mascot-slow" />
  </div>
);
