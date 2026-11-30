'use strict';
/**
 * All game content lives here: one source of truth for the server and (via the
 * catalog sent on room creation) for the TV. Emoji are used as art so the game
 * ships with zero licensed assets and renders crisply on any screen.
 */

const WORLDS = [
  { id: 'meadow', name: 'Sunny Meadow', emoji: '🌼', home: '🌾', homeName: 'the farm', sky: 0x9be7ff, ground: 0x8fdc6a },
  { id: 'jungle', name: 'Jungle Grove', emoji: '🌴', home: '🌴', homeName: 'the jungle', sky: 0xb8f2c8, ground: 0x3fae5a },
  { id: 'ocean', name: 'Ocean Cove', emoji: '🌊', home: '🌊', homeName: 'the sea', sky: 0xaee3ff, ground: 0x3aa8e0 },
  { id: 'snow', name: 'Snowy Peaks', emoji: '❄️', home: '❄️', homeName: 'the snow', sky: 0xdcebff, ground: 0xf4f9ff },
  { id: 'sky', name: 'Cloud Kingdom', emoji: '☁️', home: '☁️', homeName: 'the clouds', sky: 0xe9d8ff, ground: 0xfdf0ff },
];

// sound = what kids say; food = emoji + word. Every animal belongs to exactly one world (its "home").
const ANIMALS = [
  // Sunny Meadow
  { id: 'cow', name: 'Cow', emoji: '🐄', world: 'meadow', sound: 'Moo!', food: '🌿', foodName: 'grass' },
  { id: 'duck', name: 'Duck', emoji: '🦆', world: 'meadow', sound: 'Quack quack!', food: '🍞', foodName: 'bread crumbs' },
  { id: 'sheep', name: 'Sheep', emoji: '🐑', world: 'meadow', sound: 'Baa!', food: '🌾', foodName: 'hay' },
  { id: 'pig', name: 'Pig', emoji: '🐖', world: 'meadow', sound: 'Oink oink!', food: '🍎', foodName: 'apples' },
  { id: 'horse', name: 'Horse', emoji: '🐴', world: 'meadow', sound: 'Neigh!', food: '🥕', foodName: 'carrots' },
  { id: 'chicken', name: 'Chicken', emoji: '🐔', world: 'meadow', sound: 'Cluck cluck!', food: '🌽', foodName: 'corn' },
  // Jungle Grove
  { id: 'monkey', name: 'Monkey', emoji: '🐒', world: 'jungle', sound: 'Ooh ooh aah aah!', food: '🍌', foodName: 'bananas' },
  { id: 'elephant', name: 'Elephant', emoji: '🐘', world: 'jungle', sound: 'Toot toot!', food: '🥜', foodName: 'peanuts' },
  { id: 'lion', name: 'Lion', emoji: '🦁', world: 'jungle', sound: 'Roar!', food: '🍖', foodName: 'a big snack' },
  { id: 'parrot', name: 'Parrot', emoji: '🦜', world: 'jungle', sound: 'Squawk! Hello!', food: '🍓', foodName: 'berries' },
  { id: 'giraffe', name: 'Giraffe', emoji: '🦒', world: 'jungle', sound: 'Hmmmm!', food: '🍃', foodName: 'leaves' },
  { id: 'frog', name: 'Frog', emoji: '🐸', world: 'jungle', sound: 'Ribbit!', food: '🐛', foodName: 'little bugs' },
  // Ocean Cove
  { id: 'dolphin', name: 'Dolphin', emoji: '🐬', world: 'ocean', sound: 'Click click squeak!', food: '🐟', foodName: 'fish' },
  { id: 'whale', name: 'Whale', emoji: '🐳', world: 'ocean', sound: 'Whoooo!', food: '🦐', foodName: 'tiny shrimp' },
  { id: 'octopus', name: 'Octopus', emoji: '🐙', world: 'ocean', sound: 'Bloop bloop!', food: '🦀', foodName: 'crabs' },
  { id: 'turtle', name: 'Sea Turtle', emoji: '🐢', world: 'ocean', sound: 'Swish swish!', food: '🥬', foodName: 'sea lettuce' },
  { id: 'puffer', name: 'Pufferfish', emoji: '🐡', world: 'ocean', sound: 'Puff puff!', food: '🌿', foodName: 'seaweed' },
  { id: 'crab', name: 'Crab', emoji: '🦀', world: 'ocean', sound: 'Snip snap!', food: '🦪', foodName: 'clams' },
  // Snowy Peaks
  { id: 'penguin', name: 'Penguin', emoji: '🐧', world: 'snow', sound: 'Honk honk!', food: '🐟', foodName: 'fish' },
  { id: 'polarbear', name: 'Snow Bear', emoji: '🐻', world: 'snow', sound: 'Grrr-huff!', food: '🍯', foodName: 'a treat' },
  { id: 'owl', name: 'Snowy Owl', emoji: '🦉', world: 'snow', sound: 'Hoo hoo!', food: '🐭', foodName: 'a snack' },
  { id: 'fox', name: 'Arctic Fox', emoji: '🦊', world: 'snow', sound: 'Yip yip!', food: '🍒', foodName: 'berries' },
  { id: 'reindeer', name: 'Reindeer', emoji: '🦌', world: 'snow', sound: 'Snort snort!', food: '🍄', foodName: 'moss' },
  // Cloud Kingdom (dream animals)
  { id: 'unicorn', name: 'Unicorn', emoji: '🦄', world: 'sky', sound: 'Neigh-ho, sparkle!', food: '🌈', foodName: 'rainbows' },
  { id: 'butterfly', name: 'Butterfly', emoji: '🦋', world: 'sky', sound: 'Flutter flutter!', food: '🌸', foodName: 'flower nectar' },
  { id: 'bee', name: 'Bee', emoji: '🐝', world: 'sky', sound: 'Bzzzz!', food: '🌻', foodName: 'sunflowers' },
  { id: 'swan', name: 'Swan', emoji: '🦢', world: 'sky', sound: 'Hoo-honk!', food: '🌱', foodName: 'water plants' },
  { id: 'dragon', name: 'Dream Dragon', emoji: '🐉', world: 'sky', sound: 'Rawr! (a friendly one)', food: '⭐', foodName: 'stardust' },
];

/** Colours are always paired with a name, a pattern and an example object (colour-vision friendly). */
const COLORS = [
  { id: 'red', name: 'Red', hex: '#ff4d4d', pattern: 'dots', example: '🍎', exampleName: 'an apple' },
  { id: 'orange', name: 'Orange', hex: '#ff9f1c', pattern: 'stripes', example: '🍊', exampleName: 'an orange' },
  { id: 'yellow', name: 'Yellow', hex: '#ffd60a', pattern: 'stars', example: '🍌', exampleName: 'a banana' },
  { id: 'green', name: 'Green', hex: '#38c172', pattern: 'leaves', example: '🥦', exampleName: 'broccoli' },
  { id: 'blue', name: 'Blue', hex: '#3a86ff', pattern: 'waves', example: '💧', exampleName: 'water' },
  { id: 'purple', name: 'Purple', hex: '#9b5de5', pattern: 'hearts', example: '🍇', exampleName: 'grapes' },
  { id: 'pink', name: 'Pink', hex: '#ff7eb6', pattern: 'flowers', example: '🌸', exampleName: 'a flower' },
  { id: 'brown', name: 'Brown', hex: '#9c6644', pattern: 'checks', example: '🧸', exampleName: 'a teddy bear' },
  { id: 'white', name: 'White', hex: '#ffffff', pattern: 'clouds', example: '☁️', exampleName: 'a cloud' },
  { id: 'black', name: 'Black', hex: '#2b2d42', pattern: 'moons', example: '🎱', exampleName: 'a ball' },
];

/** What did you find? (Color Hunt show-and-tell) */
const FOUND_CATEGORIES = [
  { id: 'toy', emoji: '🧸', label: 'A toy' },
  { id: 'clothes', emoji: '👕', label: 'Clothes' },
  { id: 'food', emoji: '🍎', label: 'Food' },
  { id: 'nature', emoji: '🌿', label: 'Nature' },
  { id: 'book', emoji: '📘', label: 'A book' },
  { id: 'other', emoji: '✨', label: 'Something else' },
];

/** level 1 = everyone, 2 = 5-6, 3 = 7-8 */
const SHAPES = [
  { id: 'circle', name: 'Circle', color: '#ff6b6b', level: 1, objects: [['🍪', 'a cookie'], ['⚽', 'a ball'], ['🕐', 'a clock'], ['🍩', 'a donut'], ['🌕', 'the moon']] },
  { id: 'square', name: 'Square', color: '#4dabf7', level: 1, objects: [['🎁', 'a present'], ['🧇', 'a waffle'], ['🖼️', 'a picture frame'], ['🧊', 'an ice cube']] },
  { id: 'triangle', name: 'Triangle', color: '#51cf66', level: 1, objects: [['🍕', 'a pizza slice'], ['⛺', 'a tent'], ['🔺', 'a sign'], ['🍙', 'a rice ball']] },
  { id: 'star', name: 'Star', color: '#fcc419', level: 1, objects: [['⭐', 'a star'], ['🌟', 'a sparkle star'], ['🎖️', 'a medal star'], ['✴️', 'a star badge']] },
  { id: 'heart', name: 'Heart', color: '#f783ac', level: 2, objects: [['❤️', 'a heart'], ['💌', 'a love letter'], ['💕', 'two hearts']] },
  { id: 'rectangle', name: 'Rectangle', color: '#845ef7', level: 2, objects: [['🚪', 'a door'], ['📱', 'a phone'], ['📕', 'a book'], ['🍫', 'a chocolate bar']] },
  { id: 'diamond', name: 'Diamond', color: '#22b8cf', level: 3, objects: [['🪁', 'a kite'], ['💎', 'a gem'], ['🔷', 'a blue diamond']] },
  { id: 'oval', name: 'Oval', color: '#ff922b', level: 3, objects: [['🥚', 'an egg'], ['🏉', 'a rugby ball'], ['🥔', 'a potato']] },
];

const KINDNESS_CARDS = [
  { id: 'hug', emoji: '🤗', text: 'Give someone a gentle hug' },
  { id: 'thanks', emoji: '🙏', text: 'Say "thank you" to someone' },
  { id: 'tidy', emoji: '🧸', text: 'Help put one toy away' },
  { id: 'compliment', emoji: '🌟', text: 'Tell someone something nice about them' },
  { id: 'highfive', emoji: '🙌', text: 'Give everyone a high five' },
  { id: 'smile', emoji: '😊', text: 'Make someone smile' },
  { id: 'share', emoji: '🍪', text: 'Share something with someone' },
  { id: 'drawing', emoji: '🖍️', text: 'Draw a tiny heart for someone' },
  { id: 'water', emoji: '🥤', text: 'Bring someone a cup of water' },
  { id: 'love', emoji: '💛', text: 'Say "I love you" to your family' },
  { id: 'please', emoji: '🎀', text: 'Use a magic word: "please"' },
  { id: 'listen', emoji: '👂', text: 'Ask someone "How was your day?" and listen' },
  { id: 'pet', emoji: '🐶', text: 'Be gentle with a pet or a plant' },
  { id: 'shoes', emoji: '👟', text: 'Line up the shoes by the door' },
  { id: 'table', emoji: '🍽️', text: 'Help set or clear the table' },
  { id: 'wave', emoji: '👋', text: 'Wave hello to a neighbour or a friend' },
  { id: 'teddy', emoji: '🧸', text: 'Give a teddy a cuddle and tuck it in' },
  { id: 'cheer', emoji: '📣', text: 'Cheer for someone: "You can do it!"' },
  { id: 'plant', emoji: '🌱', text: 'Help water a plant' },
  { id: 'help', emoji: '🤝', text: 'Ask a grown-up: "Can I help you?"' },
  { id: 'sorry', emoji: '🕊️', text: 'Say a kind word to someone who feels sad' },
  { id: 'gift', emoji: '🎁', text: 'Make a pretend gift for someone' },
  { id: 'dance', emoji: '💃', text: 'Do a happy dance together' },
  { id: 'story', emoji: '📖', text: 'Show someone your favourite book' },
  { id: 'gentle', emoji: '💕', text: 'Make a heart with your hands for someone' },
  { id: 'clean', emoji: '🧽', text: 'Wipe a little spill or crumb' },
  { id: 'note', emoji: '💌', text: 'Whisper "you are special" to someone' },
  { id: 'trash', emoji: '🗑️', text: 'Put one piece of rubbish in the bin' },
  { id: 'blanket', emoji: '🛏️', text: 'Bring someone a pillow or blanket' },
  { id: 'turn', emoji: '🔄', text: 'Let someone else go first' },
];

/** Kindness Quest: who did you help? */
const HELPED = [
  { id: 'mom', emoji: '👩', label: 'Mum' },
  { id: 'dad', emoji: '👨', label: 'Dad' },
  { id: 'grandparent', emoji: '👵', label: 'Grandparent' },
  { id: 'sibling', emoji: '🧒', label: 'Brother / Sister' },
  { id: 'friend', emoji: '🧑‍🤝‍🧑', label: 'A friend' },
  { id: 'pet', emoji: '🐾', label: 'A pet / plant' },
  { id: 'everyone', emoji: '👨‍👩‍👧‍👦', label: 'Everyone' },
];

/** Phone avatars ("Buddies"). */
const BUDDIES = ['🐶', '🐱', '🐰', '🐻', '🐼', '🐨', '🦊', '🐯', '🦁', '🐮', '🐷', '🐸', '🐵', '🐔', '🐧', '🐤', '🦄', '🐙', '🐢', '🦋', '🐞', '🐳', '🦒', '🦓'];

const GARDEN_FLOWERS = ['🌷', '🌻', '🌹', '🌼', '🌸', '💐', '🌺'];

module.exports = { WORLDS, ANIMALS, COLORS, FOUND_CATEGORIES, SHAPES, KINDNESS_CARDS, HELPED, BUDDIES, GARDEN_FLOWERS };
