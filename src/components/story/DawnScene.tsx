import { storyMedia } from './media';
import { t } from '@/lib/i18n';

/** Scene 0: a shutter rises on the warehouse at dawn. */
export function DawnScene({ playVideo }: { playVideo: boolean }) {
  const { heroWide, heroTall, heroVideo } = storyMedia;
  const poster = heroWide ?? heroTall;

  return (
    <section className="story-dawn" aria-labelledby="storyTitle">
      <div className="story-view" aria-hidden="true">
        {playVideo && heroVideo ? (
          <video className="story-media" src={heroVideo} poster={poster} preload="auto" muted playsInline />
        ) : poster ? (
          <picture>
            {heroTall && <source media="(max-width: 899px)" srcSet={heroTall} />}
            <img className="story-media" src={poster} alt="" fetchPriority="high" />
          </picture>
        ) : (
          <img src="/depot.svg" className="story-depot" alt="" />
        )}
      </div>
      <div className="story-shutter" aria-hidden="true" />
      <div className="story-scrim" aria-hidden="true" />
      <div className="story-dawn-copy">
        <h1 id="storyTitle">{t('يوم التاجر يبدأ من المخزن')}</h1>
        <p>{t('كرتونة واحدة، نتابعها من لحظة وصولها حتى يُحصَّل ثمنها.')}</p>
        <p className="story-hint">{t('مرّر لتفتح المخزن')}</p>
      </div>
    </section>
  );
}
