import type { CATEGORIES } from './types.ts';

type Category = (typeof CATEGORIES)[number];

/** Sample people. The first two can be opened by any visitor from the login page. */
export const PEOPLE = [
  { key: 'riya', name: 'Riya Sharma', city: 'Indore' },
  { key: 'aarav', name: 'Aarav Mehta', city: 'Indore' },
  { key: 'meera', name: 'Meera Nair', city: 'Bengaluru' },
  { key: 'kabir', name: 'Kabir Khan', city: 'Mumbai' },
  { key: 'zoya', name: 'Zoya Ali', city: 'Bhopal' },
  { key: 'dev', name: 'Dev Patil', city: 'Pune' },
  { key: 'ananya', name: 'Ananya Joshi', city: 'Indore' },
  { key: 'vikram', name: 'Vikram Rao', city: 'Mumbai' },
] as const;
export type Person = (typeof PEOPLE)[number]['key'];

interface Item {
  key: string;
  /** How many photos the item has. One if not given. */
  photos?: 1 | 2;
  owner: Person;
  category: Category;
  title: string;
  description: string;
  condition: 'new' | 'excellent' | 'good';
  price: number;
  deposit: number;
  retail: number;
  place: keyof typeof PLACES;
  instant?: boolean;
  min?: number;
  included: string[];
  reviews: [rating: number, body: string][];
}

export const PLACES = {
  vijayNagar: { city: 'Indore', area: 'Vijay Nagar', lat: 22.7533, lng: 75.8937 },
  palasia: { city: 'Indore', area: 'Palasia', lat: 22.7244, lng: 75.8839 },
  bhawarkua: { city: 'Indore', area: 'Bhawarkua', lat: 22.6926, lng: 75.8676 },
  arera: { city: 'Bhopal', area: 'Arera Colony', lat: 23.2122, lng: 77.4316 },
  mpNagar: { city: 'Bhopal', area: 'MP Nagar', lat: 23.2332, lng: 77.4343 },
  indiranagar: { city: 'Bengaluru', area: 'Indiranagar', lat: 12.9784, lng: 77.6408 },
  koramangala: { city: 'Bengaluru', area: 'Koramangala', lat: 12.9352, lng: 77.6245 },
  bandra: { city: 'Mumbai', area: 'Bandra West', lat: 19.0607, lng: 72.8362 },
  andheri: { city: 'Mumbai', area: 'Andheri West', lat: 19.1364, lng: 72.8296 },
  kothrud: { city: 'Pune', area: 'Kothrud', lat: 18.5074, lng: 73.8077 },
  vimanNagar: { city: 'Pune', area: 'Viman Nagar', lat: 18.5679, lng: 73.9143 },
} as const;

/** The showcase. Photos are client/public/photos/<key>-1.webp, and -2.webp where photos is 2. */
export const CATALOG: Item[] = [
  { key: 'mirrorless-camera', owner: 'aarav', category: 'cameras', title: 'Mirrorless camera with zoom lens', place: 'vijayNagar', condition: 'excellent', price: 1200, deposit: 8000, retail: 165000, included: ['Camera body', 'Zoom lens', '2 batteries', '64 GB card', 'Carry bag'],
    description: 'A small camera that handles weddings, travel and video without fuss. The sensor is cleaned before every rental and both batteries come charged. I can show you the basic settings at pickup if this is your first time with a mirrorless camera.',
    reviews: [[5, 'Shot my cousin\'s sangeet with it. Both batteries were full and Aarav explained the focus modes.'], [5, 'Clean sensor, clean lens. Exactly as described.'], [4, 'Great camera. The bag strap is a little worn.'], [5, 'Pickup took five minutes.']] },
  { key: 'camcorder', photos: 2, owner: 'aarav', category: 'cameras', title: 'Full HD camcorder kit', place: 'vijayNagar', condition: 'good', price: 450, deposit: 3000, retail: 42000, instant: true, included: ['Camcorder', '3 batteries', '64 GB card', 'Charger', 'Pouch'],
    description: 'Point, zoom and record. It is easier than a big camera for college events, family functions and school plays. Small scratches on the body, none on the lens.',
    reviews: [[5, 'Recorded the whole college fest on it. The zoom is excellent.'], [4, 'Good footage. Battery life is short, but there are three.'], [5, 'My father learned to use it in five minutes.']] },
  { key: 'camera-drone', photos: 2, owner: 'kabir', category: 'cameras', title: 'Camera drone with 3 batteries', place: 'bandra', condition: 'excellent', price: 1800, deposit: 12000, retail: 110000, included: ['Drone', 'Controller', '3 batteries', 'Spare propellers', 'Hard case'],
    description: 'Stays steady in wind and comes back on its own when the battery is low. You need to follow the local flying rules and check for no-fly zones before you take off. A ten-minute practice flight at pickup is included.',
    reviews: [[5, 'Kabir did a proper practice flight with me first. Lovely footage of the fort.'], [5, 'Case, propellers, batteries, all there.'], [4, 'Superb drone. Check the no-fly map early, half of my spots were out.']] },
  { key: 'trail-motorcycle', owner: 'kabir', category: 'bikes', title: 'Trail motorcycle for off-road days', place: 'andheri', condition: 'excellent', price: 1600, deposit: 10000, retail: 285000, included: ['2 helmets', 'Knee and elbow guards', 'Bike stand', 'Puncture kit'],
    description: 'Light, tall and made for mud. It is for private tracks and off-road parks, not for the highway. Bring your driving licence to the pickup, because I check it every time.',
    reviews: [[5, 'A full day on the track and not one problem.'], [5, 'Fresh service, good tyres, clean helmets.'], [4, 'Tall seat, so sit on it before you book if you are short.']] },
  { key: 'classic-motorcycle', owner: 'dev', category: 'bikes', title: 'Classic motorcycle with leather bag', place: 'kothrud', condition: 'good', price: 1100, deposit: 7000, retail: 215000, instant: true, included: ['2 helmets', 'Leather side bag', 'Puncture kit'],
    description: 'The easy, thumping kind of ride for a weekend around the ghats. It has a few honest scratches on the tank. Bring your driving licence to the pickup.',
    reviews: [[5, 'That sound on the Lavasa road. Worth it.'], [4, 'Slightly heavy clutch, otherwise perfect.'], [5, 'Dev marked good breakfast stops on my map.']] },
  { key: 'city-bicycle', owner: 'aarav', category: 'bikes', title: 'City bicycle with recycled frame', place: 'palasia', condition: 'excellent', price: 250, deposit: 2000, retail: 24000, instant: true, included: ['Helmet', 'Lock', 'Front and rear light', 'Hand pump'],
    description: 'The frame is made from recycled plastic, so people will ask you about it. Good for riders between 165 and 180 cm. I tune the gears after every return.',
    reviews: [[5, 'Took it to Choral dam. The gears shift like new.'], [5, 'The lock and lights are a nice extra.'], [4, 'Good bike, the saddle is firm on long rides.'], [5, 'Rented for a week and paid less than two cab rides.']] },
  { key: 'camping-tent', owner: 'aarav', category: 'camping', title: '4-person camping tent', place: 'palasia', condition: 'excellent', price: 350, deposit: 2000, retail: 14000, instant: true, included: ['Tent', 'Rain cover', 'Pegs and rope', 'Ground sheet'],
    description: 'Two people can put it up in ten minutes. It is dried and aired after every trip, and the rain cover has been through a real monsoon night.',
    reviews: [[5, 'It rained all night and we stayed dry.'], [5, 'Really is ten minutes to set up.'], [4, 'Four adults is a squeeze, three is perfect.']] },
  { key: 'hiking-backpack', owner: 'zoya', category: 'camping', title: '65-litre trekking backpack', place: 'arera', condition: 'excellent', price: 150, deposit: 1000, retail: 11000, instant: true, included: ['Backpack', 'Rain cover'],
    description: 'Adjustable back length and a proper hip belt, so the weight sits on your hips and not on your shoulders. Washed after every trek.',
    reviews: [[5, 'Carried 14 kg for five days without shoulder pain.'], [5, 'Smelled fresh, which is rare for a rented bag.'], [4, 'Big and comfortable. Few outside pockets.']] },
  { key: 'camp-stove', owner: 'zoya', category: 'camping', title: 'Portable camping stove and cookware', place: 'arera', condition: 'good', price: 120, deposit: 800, retail: 5200, included: ['Stove', '2 pots', 'Kettle', 'Wind shield'],
    description: 'Boils a litre of water in about four minutes. Gas canisters are not included, because they cannot be sent back half used. I can tell you which shop has them.',
    reviews: [[5, 'Maggi at 6 am above the clouds. Thank you.'], [4, 'Works well. Buy the gas a day before.']] },
  { key: 'evening-gown', owner: 'meera', category: 'outfits', title: 'Green tiered evening gown', place: 'indiranagar', condition: 'excellent', price: 1500, deposit: 6000, retail: 48000, min: 2, included: ['Gown', 'Underskirt', 'Garment bag'],
    description: 'Seven tiers with a hand-stitched gold trim, worn four times. The bodice has margins, so a tailor can fit it from size S to M. It is dry-cleaned after every rental and the cleaning is part of the price.',
    reviews: [[5, 'Everyone thought it was made for me. Meera helped with the fitting.'], [5, 'Spotless, pressed and packed beautifully.'], [5, 'Saved us a fortune for one evening.']] },
  { key: 'silk-saree', owner: 'meera', category: 'outfits', title: 'Handwoven silk saree', place: 'indiranagar', condition: 'excellent', price: 600, deposit: 4000, retail: 28000, included: ['Saree', 'Fall and pico done', 'Garment bag'],
    description: 'A heavy handwoven silk with a contrast border. It drapes well and holds its pleats all day. The blouse is not included.',
    reviews: [[5, 'Wore it to my brother\'s wedding. So many compliments.'], [4, 'Lovely weave. It is heavy, so practise the drape once.'], [5, 'On time and freshly pressed.']] },
  { key: 'formal-suit', owner: 'kabir', category: 'outfits', title: 'Black two-piece formal suit', place: 'bandra', condition: 'excellent', price: 500, deposit: 3000, retail: 22000, instant: true, included: ['Jacket', 'Trousers', 'Tie', 'Garment bag'],
    description: 'Slim fit, size 40 jacket and 32 trousers with room to adjust. Right for an interview, a reception or a college farewell.',
    reviews: [[5, 'Wore it to my placement interview. Got the job!'], [4, 'Trousers needed a small hem, the margin was there.'], [5, 'Looks far more expensive than it is.']] },
  { key: 'party-speaker', owner: 'aarav', category: 'party', title: 'Pair of party speakers with mic', place: 'bhawarkua', condition: 'excellent', price: 700, deposit: 3500, retail: 32000, instant: true, included: ['2 speakers', 'Amplifier', 'Wireless mic', 'Cables'],
    description: 'Loud enough for a terrace with 60 people. The amplifier pairs with any phone in a few seconds and needs one normal socket. Please keep local noise hours in mind.',
    reviews: [[5, 'The whole terrace was dancing. The speakers outlasted us.'], [5, 'The mic is clear, we used it for games too.'], [4, 'Loud and clean. Heavy to carry up the stairs.'], [5, 'Booked at noon, had it by three.']] },
  { key: 'projector', owner: 'dev', category: 'party', title: 'Full HD projector with screen', place: 'vimanNagar', condition: 'excellent', price: 650, deposit: 5000, retail: 58000, included: ['Projector', '100-inch screen', 'HDMI cable', 'Remote'],
    description: 'Cricket nights, birthdays and presentations. Bright enough for a room with the lights dimmed, and the 100-inch screen stands on its own.',
    reviews: [[5, 'Watched the final with 20 friends. Felt like the stadium.'], [4, 'Best after sunset, daylight washes it out.'], [5, 'The screen is easy to put up alone.']] },
  { key: 'string-lights', owner: 'zoya', category: 'party', title: 'String lights, 50 metres', place: 'mpNagar', condition: 'good', price: 200, deposit: 1000, retail: 6000, instant: true, included: ['50 m of lights', 'Extension cord', 'Hooks'],
    description: 'Warm bulbs on a thick outdoor cable. Enough to cover a balcony, a roof line or a small garden. Two spare bulbs are in the box.',
    reviews: [[5, 'Turned a plain terrace into something special.'], [4, 'Pretty and easy. One bulb was out, spares were in the box.']] },
  { key: 'gaming-console', owner: 'dev', category: 'gaming', title: 'Gaming console with 2 controllers', place: 'kothrud', condition: 'excellent', price: 600, deposit: 5000, retail: 55000, instant: true, included: ['Console', '2 controllers', 'HDMI cable', '4 games'],
    description: 'Plug it into any TV and play. Football, racing and two co-op games are already installed. Controllers are cleaned after every return.',
    reviews: [[5, 'Best weekend with my hostel friends.'], [5, 'Games were ready to go, no downloads.'], [4, 'One controller charges slowly, still lasted the night.']] },
  { key: 'handheld-console', owner: 'meera', category: 'gaming', title: 'Handheld gaming console', place: 'koramangala', condition: 'excellent', price: 200, deposit: 1500, retail: 16000, included: ['Console', 'Charger', '6 games', 'Case'],
    description: 'The classic for train journeys and power cuts. Six games are included and the battery lasts about five hours. The screen has a fresh protector.',
    reviews: [[5, 'Kept my brother quiet from Bengaluru to Indore.'], [4, 'Great fun. Buttons are a little loose, but all of them work.'], [5, 'Clean screen and a good case.']] },
  { key: 'chess-set', owner: 'zoya', category: 'gaming', title: 'Weighted chess set with board', place: 'mpNagar', condition: 'good', price: 60, deposit: 500, retail: 3500, instant: true, included: ['Folding board', '32 pieces', '2 extra queens'],
    description: 'A folding board with weighted pieces, for a slow Sunday or for tournament practice. All pieces are counted before it goes out.',
    reviews: [[5, 'Lovely weight to the pieces.'], [5, 'Simple, cheap and exactly what we needed for a trip.']] },
  { key: 'acoustic-guitar', owner: 'aarav', category: 'music', title: 'Acoustic guitar, full size', place: 'vijayNagar', condition: 'excellent', price: 200, deposit: 1500, retail: 16000, instant: true, included: ['Guitar', 'Capo', 'Tuner', '3 picks', 'Gig bag'],
    description: 'A warm-sounding guitar with new strings, comfortable for beginners. Try it for a month before you decide to buy your own.',
    reviews: [[5, 'Learned my first four chords on it. Now I want my own.'], [5, 'New strings and in tune when I picked it up.'], [4, 'Good sound. The bag zip is stiff.']] },
  { key: 'dj-controller', owner: 'kabir', category: 'music', title: '2-channel DJ controller', place: 'andheri', condition: 'excellent', price: 900, deposit: 5000, retail: 38000, included: ['Controller', 'USB cable', 'Headphones'],
    description: 'Works with the free version of the usual DJ software. The jog wheels and pads are in top shape. You need your own laptop.',
    reviews: [[5, 'Played my first house party. Plug and play.'], [4, 'Solid controller. Install the software the day before.']] },
  { key: 'digital-keyboard', owner: 'meera', category: 'music', title: 'Digital keyboard with stand, 61 keys', place: 'koramangala', condition: 'good', price: 400, deposit: 4000, retail: 45000, min: 3, included: ['Keyboard', 'Stand', 'Sustain pedal', 'Adapter'],
    description: 'A studio classic with 61 full-size keys and a headphone socket for late practice. Two people should carry it. I rent it for at least three days.',
    reviews: [[5, 'Practised for my exam at midnight with headphones.'], [4, 'Lovely keys. Bring a friend for the pickup.']] },
  { key: 'sewing-machine', owner: 'dev', category: 'tools', title: 'Computerised sewing machine', place: 'vimanNagar', condition: 'good', price: 250, deposit: 2000, retail: 18500, instant: true, included: ['Machine', 'Foot pedal', '4 bobbins', 'Needle set'],
    description: 'Why buy one for three curtains? It has 60 stitches and an automatic needle threader. I will show you how to thread it at pickup.',
    reviews: [[5, 'Finished all the curtains in one weekend.'], [5, 'The needle threader saved my eyes.'], [4, 'Fine for cotton, slow on thick denim.']] },
  { key: 'lawn-mower', owner: 'zoya', category: 'tools', title: 'Petrol lawn mower', place: 'arera', condition: 'excellent', price: 400, deposit: 2500, retail: 24000, included: ['Mower', 'Grass bag', 'Work gloves', 'Oil bottle'],
    description: 'Cuts a medium garden in about half an hour. The blade is sharpened every month. Petrol is not included, so fill the tank before you start.',
    reviews: [[5, 'The garden looks like a cricket pitch now.'], [4, 'Works great, a bit loud.']] },
  { key: 'step-ladder', owner: 'dev', category: 'tools', title: 'Folding step ladder, 8 feet', place: 'kothrud', condition: 'good', price: 100, deposit: 800, retail: 7500, instant: true, included: ['Ladder', 'Rubber feet'],
    description: 'Light enough for one person to carry and steady on tiles. Handy for painting, fans and festival lights.',
    reviews: [[5, 'Painted two rooms with it. Very steady.'], [4, 'It does not fit in a small car, so plan how you will carry it home.']] },
];
