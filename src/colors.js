// Each category keeps one colour everywhere: graphs, item cards and lists.
const KNOWN = {
  khakhra: '#e0165f', bhakri: '#f2a100', farsan: '#0089a0', 'pickles and masala': '#6a3fd6', sweets: '#2f9e44', other: '#2f6fed',
};
const ALL = Object.values(KNOWN);
const hash = (text) => [...text].reduce((n, c) => (n * 31 + c.codePointAt(0)) >>> 0, 7);

export const categoryColor = (category) => KNOWN[category.trim().toLowerCase()] ?? ALL[hash(category) % ALL.length];

// Flavours look like themselves: [name contains, main colour, dark detail]
const FLAVOURS = [
  [/methi|palak|pudina|coriander|kothmir/i, '#8ccb3f', '#3c7a12'],
  [/pani ?puri|mint/i, '#35c3a6', '#0a6e5c'],
  [/beet/i, '#ea3d8b', '#8d0b49'],
  [/jeera|cumin|ajwain|ajmo/i, '#ffc23d', '#a66300'],
  [/garlic|lasan|onion/i, '#ffb3cd', '#b43a69'],
  [/masala|chilli|chili|mirchi|peri/i, '#ff7a45', '#b02f06'],
  [/ragi|nachni/i, '#c77dff', '#6a1fb0'],
  [/bajra/i, '#8fa8ff', '#3a4fb8'],
  [/jowar|juvar/i, '#ffe07a', '#b88700'],
  [/biscuit|butter|ghee/i, '#ffd08a', '#c96f10'],
  [/plain|sada|wheat/i, '#ffd95c', '#bd8500'],
  [/chundo|chhundo|mango|keri|pickle|athan/i, '#ff9f1c', '#b45309'],
];
const SPARE = [['#5ec8f2', '#0d6c97'], ['#ff8fab', '#b3264d'], ['#a5d86a', '#4d7f12'], ['#ffcf56', '#a86b00'], ['#b79cff', '#5a34c9']];
export const flavour = (name) => {
  const found = FLAVOURS.find(([test]) => test.test(name));
  return found ? found.slice(1) : SPARE[hash(name.toLowerCase()) % SPARE.length];
};
