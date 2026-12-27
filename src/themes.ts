export interface ThemeDef {
  id: string;
  name: string;
  description: string;
  swatch: [string, string, string];
  dark: boolean;
}

export const THEMES: ThemeDef[] = [
  {
    id: "nocturno",
    name: "Cristal Nocturno",
    description: "Violeta profundo con destellos cian",
    swatch: ["#0b0a1f", "#7c6cff", "#22d3ee"],
    dark: true,
  },
  {
    id: "aurora",
    name: "Aurora",
    description: "Verdes y turquesas del norte",
    swatch: ["#041514", "#2dd4bf", "#a3e635"],
    dark: true,
  },
  {
    id: "sakura",
    name: "Sakura",
    description: "Ciruelo oscuro con pétalos rosas",
    swatch: ["#1f0b1a", "#ff74b8", "#ffb38a"],
    dark: true,
  },
  {
    id: "oceano",
    name: "Océano Profundo",
    description: "Azules serenos y espuma brillante",
    swatch: ["#071426", "#3b9dff", "#5eead4"],
    dark: true,
  },
  {
    id: "brasa",
    name: "Brasa",
    description: "Carbón cálido y llamas ámbar",
    swatch: ["#1c0d0a", "#ff7a3d", "#ffd166"],
    dark: true,
  },
  {
    id: "neon",
    name: "Neón",
    description: "Negro absoluto, magenta y cian",
    swatch: ["#050508", "#ff2ea6", "#00e5ff"],
    dark: true,
  },
  {
    id: "bosque",
    name: "Bosque Esmeralda",
    description: "Verde musgo con luz dorada",
    swatch: ["#07150e", "#34d399", "#e2c275"],
    dark: true,
  },
  {
    id: "ambar",
    name: "Ámbar Cálido",
    description: "Café oscuro con luz de farol",
    swatch: ["#1b140c", "#f2b450", "#ffe9c2"],
    dark: true,
  },
  {
    id: "claro",
    name: "Cristal Claro",
    description: "Modo claro translúcido en lavanda",
    swatch: ["#eef0ff", "#5b5bf5", "#0ea5e9"],
    dark: false,
  },
];

export function themeById(id?: string): ThemeDef {
  return THEMES.find((t) => t.id === id) ?? THEMES[0];
}
