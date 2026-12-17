import React, { useEffect, useState } from 'react';
import { getUserIdFromToken } from '@/auth/tokenStorage';
import { getOwnBoardsByUser } from '@/services/profileService';
import styles from './AddPinModal.module.css';
import { useNavigate } from 'react-router-dom';

interface AddPinModalProps {
  onClose: () => void;
  onSelectCollection?: (id: string, name: string) => Promise<void>;
  busy?: boolean;
}

const AddPinModal: React.FC<AddPinModalProps> = ({ onClose, onSelectCollection, busy }) => {
  const navigate = useNavigate();
  const selecting = Boolean(onSelectCollection);
  const [boards, setBoards] = useState<{ id: string; name: string }[]>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!selecting) return;
    const userId = getUserIdFromToken();
    if (!userId) {
      setFailed(true);
      return;
    }
    let cancelled = false;
    getOwnBoardsByUser({ userId, limit: 100, offset: 0 })
      .then(items => { if (!cancelled) setBoards(items ?? []); })
      .catch(() => { if (!cancelled) setFailed(true); });
    return () => { cancelled = true; };
  }, [selecting]);

  if (onSelectCollection) {
    return (
      <div className={styles.overlay} onClick={busy ? undefined : onClose}>
        <div className={styles.modal} role="dialog" aria-label="Выбрать подборку" onClick={e => e.stopPropagation()}>
          <div className={styles.header_container}>
            <h2 className={styles.title}>Выбрать подборку</h2>
            <button className={styles.closeBtn} aria-label="Закрыть" disabled={busy} onClick={onClose} />
          </div>
          {failed ? <p>Не удалось загрузить подборки</p>
            : !boards ? <p>Загрузка…</p>
            : !boards.length ? <p>У вас пока нет подборок</p>
            : boards.map(board => (
              <button key={board.id} className={styles.option} disabled={busy}
                onClick={() => void onSelectCollection(board.id, board.name)}>
                {board.name}
              </button>
            ))}
        </div>
      </div>
    );
  }

  return (
    <div className={styles.overlay} onClick={onClose}>
      <div
        className={styles.modal}
        onClick={(e) => e.stopPropagation()} // ← предотвращает закрытие при клике внутри модалки
      >
        <div className={styles.header_container}>
          <h2 className={styles.title}>Add pin to collection</h2>
          <button className={styles.closeBtn} onClick={onClose}></button>
        </div>

        <button className={`${styles.option} ${styles.first}`}>Create a new pin</button>
        <button className={styles.option} onClick={() => navigate('/likes/feed')}>
          Add from My pins
        </button>
        <button className={styles.option}>Add from Likes</button>
        <button className={styles.option}>Add from Bookmarks</button>
        <button className={styles.option}>Add by link</button>
      </div>
    </div>
  );
};

export default AddPinModal;
