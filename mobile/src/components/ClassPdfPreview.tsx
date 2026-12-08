import React, { createElement } from 'react';
import { Platform, View } from 'react-native';
import { WebView } from 'react-native-webview';
import { Colors } from '../theme';

/**
 * Screen-only preview of the class PDF HTML. The pages are laid out at A4 width
 * (794 CSS px) and scaled to the device, so what the admin sees is the same
 * document that will be printed or downloaded. Print output is unaffected: the
 * extra rules apply to @media screen only.
 */
export const PREVIEW_PAGE_WIDTH = 794;

export function previewDocument(html: string): string {
  const screenCss = `<style>@media screen {
    html, body { background: #8a8a8a; }
    body { margin: 0; padding: 12px 0; }
    .class-report-page { background: #fff; width: ${PREVIEW_PAGE_WIDTH}px; min-height: 1123px; box-sizing: border-box; padding: 30px; margin: 0 auto 16px; box-shadow: 0 2px 8px rgba(0,0,0,.35); }
  }</style>`;
  return html
    .replace(/<meta name="viewport"[^>]*>/i, `<meta name="viewport" content="width=${PREVIEW_PAGE_WIDTH + 26}" />`)
    .replace(/<\/head>/i, screenCss + '</head>');
}

export function ClassPdfPreview({ html }: { html: string }) {
  const doc = previewDocument(html);
  if (Platform.OS === 'web') {
    return (
      <View style={{ flex: 1, backgroundColor: Colors.background }}>
        {createElement('iframe', { srcDoc: doc, title: 'Class PDF preview', style: { border: 0, width: '100%', height: '100%' } })}
      </View>
    );
  }
  return (
    <WebView
      originWhitelist={['*']}
      source={{ html: doc }}
      style={{ flex: 1, backgroundColor: Colors.background }}
      scalesPageToFit
      setBuiltInZoomControls
      setDisplayZoomControls={false}
      javaScriptEnabled={false}
    />
  );
}
