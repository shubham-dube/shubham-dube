import { SiliconHome } from '@/components/silicon/SiliconHome';
import { PersonJsonLd } from '@/components/site/PersonJsonLd';

/**
 * The home page is one instrument: a processor you open chapter by chapter.
 * It brings its own chrome, so it lives outside the (site) layout.
 * The 3D engine is loaded by SiliconHome after the text is already on screen.
 */
export default function HomePage() {
  return (
    <>
      <PersonJsonLd />
      <SiliconHome />
    </>
  );
}
