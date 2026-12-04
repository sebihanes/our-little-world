export function PixelHeart({ size = 18, color = '#e8506a' }: { size?: number; color?: string }) {
  return (
    <svg width={size} height={(size * 8) / 9} viewBox="0 0 9 8" shapeRendering="crispEdges" aria-hidden>
      <path fill={color} d="M1 0h2v1h1v1h1V1h1V0h2v1h1v3H8v1H7v1H6v1H5v1H4V7H3V6H2V5H1V4H0V1h1z" />
      <path fill="#fff" fillOpacity=".55" d="M1 1h1v1h1v1H1z" />
    </svg>
  );
}

export function Logo({ small = false }: { small?: boolean }) {
  return (
    <div className={`logo ${small ? 'logo--small' : ''}`}>
      <span className="logo__line">Our Little</span>
      <span className="logo__line logo__line--accent">
        World <PixelHeart size={small ? 16 : 26} />
      </span>
    </div>
  );
}
