import brandMark from "../assets/fairway_impact_logo-removebg-preview.png";

export default function BrandLogo({ light = false, compact = false }) {
  const textTone = light ? "text-white" : "text-on-surface";
  const accentTone = light ? "text-[#90d4ff]" : "text-primary";
  const subTone = light ? "text-white/70" : "text-on-surface-variant";

  if (compact) {
    return (
      <span className="inline-flex items-center gap-2">
        <img src={brandMark} alt="Fairway Impact" className="h-10 w-10 object-contain" />
        <span className={`font-headline text-2xl font-black tracking-tight ${textTone}`}>
          Fairway <span className={accentTone}>Impact</span>
        </span>
      </span>
    );
  }

  return (
    <span className="inline-flex items-center gap-3">
      <img src={brandMark} alt="Fairway Impact" className="h-12 w-12 object-contain" />
      <span className="inline-flex flex-col leading-none">
        <span className={`font-headline text-2xl font-black tracking-tight ${textTone}`}>
          Fairway <span className={accentTone}>Impact</span>
        </span>
        <span className={`font-label text-[10px] font-bold uppercase tracking-[0.18em] ${subTone}`}>
          Play For Purpose
        </span>
      </span>
    </span>
  );
}
