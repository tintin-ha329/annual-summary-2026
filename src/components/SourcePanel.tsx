import { GUIDED_QUESTIONS } from '../data/options';
import { photoMetaText } from '../lib/reportText';
import type { DraftState } from '../types';

export function SourcePanel({
  state,
}: {
  state: Pick<DraftState, 'freeText' | 'guided' | 'events' | 'photos'>;
}) {
  const freeText = state.freeText.trim();
  const guided = GUIDED_QUESTIONS.map((question) => ({
    question,
    answer: (state.guided[question.id] ?? '').trim(),
  })).filter((item) => item.answer.length > 0);
  const events = state.events.filter((event) => event.description.trim());
  const photos = state.photos.filter(
    (photo) => photo.caption.trim() || photo.dateText.trim() || photo.location.trim(),
  );
  const hasAny = freeText || guided.length > 0 || events.length > 0 || photos.length > 0;

  return (
    <aside className="source-panel" aria-label="原始素材" data-source-panel>
      <header className="source-panel-head">
        <p className="source-panel-kicker">只保存在本机</p>
        <h2 className="subheading">原始素材</h2>
        <p className="source-panel-lead">
          对照你原本写下的内容。修改正文时，可以看这里哪些事实和说法来自你自己。
        </p>
      </header>

      {!hasAny ? (
        <p className="source-empty">还没有填写原始记录。</p>
      ) : (
        <>
          {freeText ? (
            <section className="source-section">
              <h3>自由记录</h3>
              <p className="source-free-text">{freeText}</p>
            </section>
          ) : null}

          {guided.length > 0 ? (
            <section className="source-section">
              <h3>引导问答</h3>
              <div className="source-guided">
                {guided.map((item) => (
                  <div key={item.question.id}>
                    <p className="source-question">{item.question.question}</p>
                    <p className="source-answer">{item.answer}</p>
                  </div>
                ))}
              </div>
            </section>
          ) : null}

          {events.length > 0 ? (
            <section className="source-section">
              <h3>年度事件</h3>
              <ul className="source-list">
                {events.map((event) => (
                  <li key={event.id}>
                    <span>{event.month ? `${event.month} 月` : '未标月份'}</span>
                    <p>{event.description.trim()}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {photos.length > 0 ? (
            <section className="source-section">
              <h3>照片说明</h3>
              <ul className="source-list">
                {photos.map((photo) => (
                  <li key={photo.id}>
                    <span>{photo.caption.trim() || photo.name}</span>
                    <p>{photoMetaText(photo) || '没有填写日期或地点'}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </>
      )}

      <p className="source-panel-note">
        以上内容只用于你在本站发起的生成 / 重写请求。切换版式、调整模块、填写和预览纪念册不会发送新的 API 请求。
      </p>
    </aside>
  );
}
