export function BreezyPianoLogo({ className = 'size-9 shrink-0' }: { className?: string }) {
  return (
    <span
      data-brand-mark
      aria-hidden="true"
      className={className}
      style={{
        backgroundImage: "url('/brand/breezy-piano-logo-round.svg')",
        backgroundPosition: 'center',
        backgroundRepeat: 'no-repeat',
        backgroundSize: 'contain',
      }}
    />
  );
}

export function SidebarBrand({ collapsed }: { collapsed: boolean }) {
  return (
    <>
      <BreezyPianoLogo className={`shrink-0 ${collapsed ? 'size-9 lg:size-8' : 'size-9'}`} />
      <span
        data-sidebar-label
        className={`font-heading text-lg font-semibold tracking-tight ${collapsed ? 'lg:sr-only' : ''}`}
      >
        Breezy Piano
      </span>
    </>
  );
}
