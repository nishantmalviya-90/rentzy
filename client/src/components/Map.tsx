import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { useEffect, useRef } from 'react';
import { useNavigate } from 'react-router';
import { rupees } from '../lib/format.ts';
import type { Card } from '../lib/types.ts';

const TILES = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors';

function useMap(center: [number, number], zoom: number) {
  const box = useRef<HTMLDivElement>(null);
  const map = useRef<L.Map>(null);
  useEffect(() => {
    const created = L.map(box.current!, { scrollWheelZoom: false, zoomControl: true }).setView(center, zoom);
    L.tileLayer(TILES, { attribution: CREDIT, maxZoom: 18, referrerPolicy: 'strict-origin-when-cross-origin' }).addTo(created);
    map.current = created;
    return () => {
      created.remove();
      map.current = null;
    };
    // The map is created once. The effects below move it.
    // eslint-disable-next-line
  }, []);
  return { box, map };
}

/** Every item as a price on the map. */
export function ResultsMap({ cards, query = '', className = '' }: { cards: Card[]; query?: string; className?: string }) {
  const { box, map } = useMap([21.5, 77.5], 5);
  const navigate = useNavigate();
  useEffect(() => {
    if (!map.current || !cards.length) return;
    const group = L.featureGroup(cards.map((card) => {
      const label = document.createElement('span');
      label.textContent = rupees(card.price_per_day);
      const popup = document.createElement('button');
      popup.type = 'button';
      popup.className = 'block w-full text-left';
      const photo = document.createElement('img');
      Object.assign(photo, { src: card.photos[0] ?? '', alt: '', className: 'h-28 w-full object-cover' });
      photo.onerror = () => photo.remove();
      const text = document.createElement('span');
      text.className = 'block p-3 font-semibold';
      text.textContent = `${card.title}, ${rupees(card.price_per_day)} a day`;
      popup.append(photo, text);
      popup.onclick = () => navigate(`/items/${card.id}${query}`, { state: { card } });
      return L.marker([card.lat, card.lng], { icon: L.divIcon({ className: 'price-pin', html: label }), title: card.title, alt: card.title }).bindPopup(popup, { closeButton: true });
    })).addTo(map.current);
    map.current.fitBounds(group.getBounds(), { padding: [50, 50], maxZoom: 13 });
    return () => { group.remove(); };
  }, [cards, map, navigate, query]);
  return <div ref={box} className={className} />;
}

/** The area of one item. A circle, because the exact address stays private until a booking is accepted. */
export function AreaMap({ lat, lng, className = '' }: { lat: number; lng: number; className?: string }) {
  const { box, map } = useMap([lat, lng], 13);
  useEffect(() => {
    if (!map.current) return;
    map.current.setView([lat, lng], 13);
    const circle = L.circle([lat, lng], { radius: 900, color: '#6a35e0', fillColor: '#c22f78', fillOpacity: 0.18, weight: 2 }).addTo(map.current);
    return () => { circle.remove(); };
  }, [lat, lng, map]);
  return <div ref={box} className={className} />;
}

/** Tap the map to set where an item can be picked up. */
export function PickMap({ lat, lng, onPick, className = '' }: { lat: number; lng: number; onPick: (lat: number, lng: number) => void; className?: string }) {
  const { box, map } = useMap([lat, lng], 12);
  const pick = useRef(onPick);
  pick.current = onPick;
  useEffect(() => {
    if (!map.current) return;
    const pin = document.createElement('span');
    pin.textContent = 'Pickup';
    const marker = L.marker([lat, lng], { icon: L.divIcon({ className: 'price-pin on', html: pin }) }).addTo(map.current);
    map.current.panTo([lat, lng]);
    const listen = (event: L.LeafletMouseEvent) => pick.current(Number(event.latlng.lat.toFixed(4)), Number(event.latlng.lng.toFixed(4)));
    map.current.on('click', listen);
    return () => {
      marker.remove();
      map.current?.off('click', listen);
    };
  }, [lat, lng, map]);
  return <div ref={box} className={className} />;
}
