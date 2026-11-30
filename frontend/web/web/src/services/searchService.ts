import { gql } from '@apollo/client';
import { apolloClient } from '@/api/apolloClient';

interface SearchPin {
  id: string;
  name: string;
  address?: string | null;
  owner: { id: string; nickTag: string; profilePicture?: string | null };
  images?: { imageUrl: string; orderNumber: number }[] | null;
}

const pinCard = gql`
  query SearchPinCard($id: UUID!) {
    pin(id: $id) {
      id
      name
      address
      owner { id nickTag profilePicture }
      images { id imageUrl orderNumber }
    }
  }
`;

export async function searchPins(query: string, signal: AbortSignal) {
  // The demo feed endpoint supplies rank only. Load current cards through Apollo.
  const response = await fetch('/pin-search', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      query: 'query SearchPins($q: String!) { searchPins(query: $q) { pin_id } }',
      variables: { q: query },
    }),
    signal,
  });
  if (!response.ok) throw new Error('Search unavailable');
  const result: {
    data?: { searchPins: { pin_id: string }[] };
    errors?: unknown[];
  } = await response.json();
  if (result.errors?.length || !result.data) throw new Error('Search failed');

  const cards = await Promise.allSettled(result.data.searchPins.map(async hit => {
    const { data } = await apolloClient.query<{ pin: SearchPin | null }>({
      query: pinCard,
      variables: { id: hit.pin_id },
      fetchPolicy: 'no-cache',
      context: { fetchOptions: { signal }, queryDeduplication: false },
    });
    return data.pin;
  }));
  const pins = cards.flatMap(card =>
    card.status === 'fulfilled' && card.value ? [card.value] : [],
  );
  if (cards.length && !pins.length) throw new Error('No cards available');
  return { pins, partial: cards.length !== pins.length };
}
