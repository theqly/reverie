import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { getUserIdFromToken } from '@/auth/tokenStorage';
import PinGrid from '@/features/pins/components/PinGrid';
import { searchPins } from '@/services/searchService';
import Header from './Header';
import styles from './Feed.module.css';

function Results({ query }: { query: string }) {
  const navigate = useNavigate();
  const [result, setResult] = useState<Awaited<ReturnType<typeof searchPins>>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    searchPins(query, controller.signal)
      .then(data => { if (!controller.signal.aborted) setResult(data); })
      .catch(() => { if (!controller.signal.aborted) setFailed(true); });
    return () => controller.abort();
  }, [query]);

  if (failed) return <p role="alert">Не удалось загрузить результаты. Попробуйте позже.</p>;
  if (!result) return <p role="status">Ищем пины…</p>;
  if (!result.pins.length) return <p>Ничего не найдено. Попробуйте другое название.</p>;

  return (
    <>
      {result.partial && <p role="status">Часть пинов недоступна.</p>}
      <PinGrid
        pins={result.pins.map(pin => ({
          id: pin.id,
          title: pin.name,
          location: pin.address ?? '',
          image: pin.images?.slice().sort((a, b) => a.orderNumber - b.orderNumber)[0]?.imageUrl,
          author: pin.owner.nickTag,
          authorAvatar: pin.owner.profilePicture,
          ownerId: pin.owner.id,
        }))}
        onPinClick={id => navigate(`/pin/${id}`)}
      />
    </>
  );
}

export default function SearchPage() {
  const [params] = useSearchParams();
  const query = params.get('q')?.trim() ?? '';
  return (
    <>
      <Header />
      <main className={styles.collectionContent}>
        <Link to="/feed">← В ленту</Link>
        <h2 className={styles.h_header}>{query ? `Пины по запросу «${query}»` : 'Поиск пинов'}</h2>
        {!getUserIdFromToken() ? <Link to="/login">Войдите для поиска</Link>
          : query ? <Results key={query} query={query} /> : <p>Введите запрос в строку поиска.</p>}
      </main>
    </>
  );
}
