import { Font } from "@react-pdf/renderer";
import path from "node:path";

Font.register({
  family: "Noto Sans",
  fonts: [
    { src: path.join(process.cwd(), "lib/pdf/fonts/NotoSans-Regular.ttf"), fontWeight: 400 },
    { src: path.join(process.cwd(), "lib/pdf/fonts/NotoSans-Bold.ttf"), fontWeight: 700 },
  ],
});
Font.registerHyphenationCallback((word) => [word]);
