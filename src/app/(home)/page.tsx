import { RequestHome } from '@/components/request/RequestHome';
import { PersonJsonLd } from '@/components/site/PersonJsonLd';

/**
 * The home page follows one request through everything I build: phone, servers,
 * the teams I have worked with, the data centre of projects, the stack, and back.
 * It brings its own chrome, so it lives outside the (site) layout.
 * The 3D engine is loaded by RequestHome after the text is already on screen.
 */
export default function HomePage() {
  return (
    <>
      <PersonJsonLd />
      <RequestHome />
    </>
  );
}
