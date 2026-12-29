import { useState } from 'react';
import type { DragEvent } from 'react';
import { ALBUM_MODULE_OPTIONS } from '../data/options';
import { albumModuleHasContent, moduleLabel, orderedModules } from '../lib/album';
import type {
  AlbumModuleId,
  AlbumState,
  PhotoAsset,
  Report,
  YearEvent,
} from '../types';

export function AlbumModulePanel({
  album,
  report,
  events,
  photos,
  onChange,
}: {
  album: AlbumState;
  report: Report;
  events: YearEvent[];
  photos: PhotoAsset[];
  onChange: (updater: (album: AlbumState) => AlbumState) => void;
}) {
  const [dragging, setDragging] = useState<AlbumModuleId | null>(null);
  const [over, setOver] = useState<AlbumModuleId | null>(null);
  const modules = orderedModules(album);

  const move = (fromId: AlbumModuleId, toId: AlbumModuleId) => {
    if (fromId === toId) return;
    onChange((current) => {
      const list = orderedModules(current);
      const fromIndex = list.findIndex((item) => item.id === fromId);
      const toIndex = list.findIndex((item) => item.id === toId);
      if (fromIndex < 0 || toIndex < 0) return current;
      const next = [...list];
      const [moved] = next.splice(fromIndex, 1);
      next.splice(toIndex, 0, moved);
      return { ...current, modules: next };
    });
  };

  const moveBy = (id: AlbumModuleId, direction: -1 | 1) => {
    const index = modules.findIndex((item) => item.id === id);
    const target = modules[index + direction];
    if (target) move(id, target.id);
  };

  const setVisible = (id: AlbumModuleId, visible: boolean) => {
    onChange((current) => ({
      ...current,
      modules: orderedModules(current).map((item) =>
        item.id === id ? { ...item, visible } : item,
      ),
    }));
  };

  const onDragStart = (event: DragEvent<HTMLLIElement>, id: AlbumModuleId) => {
    setDragging(id);
    event.dataTransfer.effectAllowed = 'move';
    event.dataTransfer.setData('text/plain', id);
  };

  const onDrop = (event: DragEvent<HTMLLIElement>, targetId: AlbumModuleId) => {
    event.preventDefault();
    const fromId = (event.dataTransfer.getData('text/plain') || dragging) as AlbumModuleId;
    if (fromId && ALBUM_MODULE_OPTIONS.some((option) => option.id === fromId)) {
      move(fromId, targetId);
    }
    setDragging(null);
    setOver(null);
  };

  return (
    <section className="album-module-panel" aria-label="纪念册模块">
      <header className="album-module-panel-head">
        <div>
          <h2 className="subheading">纪念册模块</h2>
          <p className="album-module-panel-lead">
            拖动调整顺序，取消勾选即可隐藏。空白模块在预览和导出时会自动省略；编辑模式下会显示它们的输入区。
          </p>
        </div>
        <span className="album-module-count">{modules.length} 个模块</span>
      </header>
      <ol className="album-module-list">
        {modules.map((setting, index) => {
          const hasContent = albumModuleHasContent(setting.id, album, report, events, photos);
          const hidden = !setting.visible;
          const empty = !hasContent;
          return (
            <li
              key={setting.id}
              className={`album-module-row ${hidden ? 'is-hidden' : ''} ${
                empty ? 'is-empty' : ''
              } ${over === setting.id ? 'is-over' : ''}`}
              draggable
              onDragStart={(event) => onDragStart(event, setting.id)}
              onDragEnd={() => {
                setDragging(null);
                setOver(null);
              }}
              onDragOver={(event) => {
                if (!dragging || dragging === setting.id) return;
                event.preventDefault();
                event.dataTransfer.dropEffect = 'move';
                setOver(setting.id);
              }}
              onDragLeave={() => setOver((current) => (current === setting.id ? null : current))}
              onDrop={(event) => onDrop(event, setting.id)}
            >
              <span className="album-module-grip" aria-hidden="true">
                ⠿
              </span>
              <label className="album-module-check">
                <input
                  type="checkbox"
                  checked={setting.visible}
                  aria-label={`显示${moduleLabel(setting.id)}模块`}
                  onChange={(event) => setVisible(setting.id, event.target.checked)}
                />
                <span className="album-module-name">{moduleLabel(setting.id)}</span>
              </label>
              <span className={`album-module-status ${hidden ? 'is-hidden' : empty ? 'is-empty' : ''}`}>
                {empty ? '空白，自动隐藏' : hidden ? '已隐藏' : '显示中'}
              </span>
              <span className="album-module-moves">
                <button
                  type="button"
                  className="album-module-move"
                  disabled={index === 0}
                  aria-label={`上移${moduleLabel(setting.id)}`}
                  onClick={() => moveBy(setting.id, -1)}
                >
                  ↑
                </button>
                <button
                  type="button"
                  className="album-module-move"
                  disabled={index === modules.length - 1}
                  aria-label={`下移${moduleLabel(setting.id)}`}
                  onClick={() => moveBy(setting.id, 1)}
                >
                  ↓
                </button>
              </span>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
