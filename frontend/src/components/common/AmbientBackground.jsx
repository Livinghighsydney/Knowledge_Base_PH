// App-wide ambient aurora: a few large, super-soft glows that slowly drift and
// morph behind all content. Pure CSS (see .aurora in base.css) — no JS loop,
// transform-only motion, honors prefers-reduced-motion.
export default function AmbientBackground() {
  return (
    <div className="aurora" aria-hidden="true">
      <i className="aurora__blob aurora__blob--1" />
      <i className="aurora__blob aurora__blob--2" />
      <i className="aurora__blob aurora__blob--3" />
      <i className="aurora__blob aurora__blob--4" />
      <i className="aurora__blob aurora__blob--5" />
    </div>
  );
}
