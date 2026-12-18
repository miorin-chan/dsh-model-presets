import { scriptRuns } from './script-runs.js'

/** Only compensate user-supplied text, leaving translated labels untouched. */
export function PresetTitle({ text }: { text: string }) {
  return <bdi className="dsmp-title">{scriptRuns(text).map(({ text, script }, index) => (
    <span key={index} data-script={script}>{text}</span>
  ))}</bdi>
}

export const TITLE_STYLE = `.dsmp-title [data-script='alphabetic']:lang(zh) {
  font-size-adjust: ex-height 0.56;
  font-weight: 500;
}`
