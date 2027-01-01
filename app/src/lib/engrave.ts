// OpenSheetMusicDisplay as the app uses it for short scores; loaded when it is needed first.
import type { OpenSheetMusicDisplay } from 'opensheetmusicdisplay';

export async function openScore(el: HTMLElement, xml: string): Promise<OpenSheetMusicDisplay> {
  const { OpenSheetMusicDisplay } = await import('opensheetmusicdisplay');
  const osmd = new OpenSheetMusicDisplay(el, { autoResize: false, backend: 'svg', drawTitle: false, drawSubtitle: false, drawComposer: false, drawLyricist: false, drawCredits: false, drawPartNames: false, drawPartAbbreviations: false, drawMeasureNumbers: true, drawingParameters: 'compacttight' });
  await osmd.load(xml);
  return osmd;
}
export async function drawScore(el: HTMLElement, xml: string, zoom: number) {
  const osmd = await openScore(el, xml);
  osmd.Zoom = zoom;
  osmd.render();
}
