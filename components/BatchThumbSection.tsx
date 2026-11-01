'use client';

import { useEffect, useRef, useState } from 'react';
import { getCarById, displayCode, type TomicaCar } from '@/lib/tomica-data';
import { useCollection } from '@/lib/useCollection';
import { useApiKey } from '@/lib/useApiKey';
import { makeThumb, saveCarThumb, searchThumbnail, thumbQuery } from '@/lib/thumbs';
import { SearchIcon } from '@/components/icons';

// Finds thumbnails one by one for garage cars that have no picture at all
export default function BatchThumbSection({ className }: { className?: string }) {
  const [apiKey] = useApiKey();
  const { collectedByCar, imageByCar } = useCollection();
  const [running, setRunning] = useState(false);
  const [progress, setProgress] = useState('');
  const [summary, setSummary] = useState('');
  const stopRef = useRef(false);
  const unmountedRef = useRef(false);

  // Abort the loop when leaving the page
  useEffect(() => {
    unmountedRef.current = false;
    return () => {
      unmountedRef.current = true;
      stopRef.current = true;
    };
  }, []);

  const pending: TomicaCar[] = [];
  for (const id of collectedByCar.keys()) {
    const car = getCarById(id);
    if (car && !car.image && !imageByCar.has(id)) pending.push(car);
  }

  const run = async () => {
    const queue = [...pending];
    const total = queue.length;
    stopRef.current = false;
    setRunning(true);
    setSummary('');
    let added = 0;
    let missed = 0;
    let done = 0;
    let busyHit = false;
    for (const car of queue) {
      if (stopRef.current) break;
      setProgress(`第 ${done + 1} / ${total} 台：No.${displayCode(car.code, car.number)} ${car.name_ja}`);
      const { found, busy } = await searchThumbnail(thumbQuery(car), apiKey, { carId: car.id, exclude: [] });
      const src = found ? await makeThumb(found.dataUrl) : undefined;
      if (found && src) {
        await saveCarThumb(car.id, src, found.source);
        added++;
      } else if (busy) {
        busyHit = true;
        break;
      } else {
        missed++;
      }
      done++;
    }
    if (unmountedRef.current) return; // left the page; nothing to show
    const left = total - added - missed;
    if (busyHit) {
      setSummary(`Gemini 額度暫時用完或忙碌，已補 ${added} 台，還剩 ${left} 台，稍後再按一次會接著補`);
    } else if (left > 0) {
      setSummary(`已停止：補了 ${added} 台，沒找到 ${missed} 台，還剩 ${left} 台`);
    } else {
      setSummary(`補了 ${added} 台，沒找到 ${missed} 台`);
    }
    setProgress('');
    setRunning(false);
  };

  const stop = () => {
    stopRef.current = true;
    // The current car finishes first; reflect the stop right away in the UI
    setProgress('正在停止，等這台跑完…');
  };

  return (
    <section className={className}>
      <h2 className="mb-1 text-base font-medium">補齊車庫缺圖</h2>
      <p className="mb-3 text-sm text-muted">
        {pending.length > 0 ? `${pending.length} 台車庫收藏還沒有縮圖` : '車庫的車都有縮圖了'}
      </p>
      {pending.length > 0 && (
        <button
          onClick={running ? stop : run}
          className={
            running
              ? 'press flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] border border-line bg-surface text-sm font-medium'
              : 'press flex h-11 w-full items-center justify-center gap-1.5 rounded-[10px] bg-[#e50012] text-sm font-medium text-white'
          }
        >
          {!running && <SearchIcon size={18} />}
          {running ? '停止' : '補齊缺圖'}
        </button>
      )}
      <div aria-live="polite" className="text-sm text-muted">
        {running && <p className="mt-2">請保持此頁開著</p>}
        {progress && <p className="mt-1">{progress}</p>}
        {summary && <p className="mt-2 text-ink">{summary}</p>}
      </div>
    </section>
  );
}
