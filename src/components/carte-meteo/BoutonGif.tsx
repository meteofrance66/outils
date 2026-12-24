/** « GIF animé », à côté du bouton de la vidéo MP4 : la même animation, en boucle et sans son. */
export default function BoutonGif({ onClick, disabled, className = '' }: { onClick: () => void; disabled?: boolean; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      title="La même animation en GIF : en boucle, sans son, grand côté de 960 px au plus (15 Mo environ au plus)"
      className={`rounded-lg border border-[#e00020] px-4 py-2 text-sm font-semibold text-[#e00020] disabled:opacity-60 ${className}`}
    >
      🖼 GIF animé
    </button>
  );
}
