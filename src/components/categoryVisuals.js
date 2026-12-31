import React from 'react';

// The look of each category. Shared by the add form and the widget previews.

// One hue per category, used to tint its icon.
export const categoryHue = {
  Milk: 205,
  Vegetables: 140,
  Fruits: 355,
  Groceries: 30,
  Chicken: 20,
  Eggs: 45,
  Petrol: 265,
  Bills: 190,
  Others: 230,
  Salary: 150,
};

/** The full colour of a category, for bars and seals. */
export const categoryColor = (name) => (name in categoryHue ? `hsl(${categoryHue[name]} 58% 40%)` : '#A08A80');
/** Its icon on a light ground of the same colour. */
export const categorySeal = (name) => {
  const hue = categoryHue[name] ?? categoryHue.Others;
  return { color: `hsl(${hue} 60% 34%)`, background: `radial-gradient(circle at 35% 28%, #fff, hsl(${hue} 72% 89%) 75%)`, borderColor: `hsl(${hue} 45% 68%)` };
};

// Line icons (24px grid, drawn with a stroke) so every phone renders them the same.
export const categoryIcons = {
  Milk: (
    <>
      <path d="M8 3h8l1 4v13a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1V7z" />
      <path d="M7 7h10" />
      <path d="M10 13h4" />
    </>
  ),
  Vegetables: (
    <>
      <path d="M5 19c0-8 5-14 14-14 0 9-6 14-14 14z" />
      <path d="M5 19l9-9" />
    </>
  ),
  Fruits: (
    <>
      <path d="M12 8c-3-2-7 0-7 5 0 4 3 8 5 8 1 0 1.2-.5 2-.5s1 .5 2 .5c2 0 5-4 5-8 0-5-4-7-7-5z" />
      <path d="M12 8c0-2 1-4 3-5" />
    </>
  ),
  Groceries: (
    <>
      <path d="M3 10h18l-2 10H5z" />
      <path d="M8 10l3-6M16 10l-3-6" />
    </>
  ),
  Chicken: (
    <>
      <circle cx="9" cy="9" r="5" />
      <path d="M13 13l6 6" />
      <path d="M17 21l4-4" />
    </>
  ),
  Eggs: <path d="M12 3c4 0 7 6 7 11a7 7 0 0 1-14 0c0-5 3-11 7-11z" />,
  Petrol: (
    <>
      <rect x="5" y="3" width="9" height="18" rx="1.5" />
      <path d="M5 10h9" />
      <path d="M14 8h2.5A1.5 1.5 0 0 1 18 9.5V16a1.5 1.5 0 0 0 3 0V9l-3-3" />
    </>
  ),
  Bills: (
    <>
      <path d="M6 3h12v18l-3-2-3 2-3-2-3 2z" />
      <path d="M9 8h6M9 12h6" />
    </>
  ),
  Others: (
    <>
      <circle cx="6" cy="12" r="1.4" />
      <circle cx="12" cy="12" r="1.4" />
      <circle cx="18" cy="12" r="1.4" />
    </>
  ),
  Salary: (
    <>
      <rect x="3" y="7" width="18" height="13" rx="2" />
      <path d="M9 7V5h6v2" />
      <path d="M3 13h18" />
    </>
  ),
};
