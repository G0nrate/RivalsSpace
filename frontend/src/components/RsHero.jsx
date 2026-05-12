/**
 * Шапка страницы в стиле раздела «Турниры»: градиент, фиолетовая окантовка.
 */
export default function RsHero({ eyebrow, title, subtitle, right }) {
  return (
    <div className="rs-hero-band">
      <div className="rs-hero-band-inner">
        <div>
          {eyebrow && (
            <div className="rs-hero-eyebrow">{eyebrow}</div>
          )}
          <h1 className="rs-hero-title">{title}</h1>
          {subtitle && (
            <p className="rs-hero-subtitle">{subtitle}</p>
          )}
        </div>
        {right}
      </div>
    </div>
  );
}
