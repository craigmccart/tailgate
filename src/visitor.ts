import '@fontsource/saira-condensed/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import './visitor.css';

const template = document.querySelector<HTMLTemplateElement>('#visitor')!;
document.querySelector('#game')!.replaceWith(template.content.cloneNode(true));
const video = document.querySelector<HTMLVideoElement>('.trailer video')!;
const play = document.querySelector<HTMLButtonElement>('.trailer button')!;
play.addEventListener('click', () => {
  play.hidden = true;
  video.controls = true;
  video.focus();
  // Leave native controls available if the browser blocks playback.
  void video.play().catch(() => video.focus());
});

const button = document.querySelector<HTMLButtonElement>('.details button')!;
const status = document.querySelector<HTMLOutputElement>('.pass output')!;
const link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]')!.href;

button.addEventListener('click', async () => {
  try {
    await navigator.clipboard.writeText(link);
    status.textContent = 'Game link copied';
  } catch {
    status.textContent = link;
    button.textContent = 'Press and hold the link below';
    button.disabled = true;
  }
});
