import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// O `next lint` saiu no Next 16: `npm run lint` chama o ESLint direto, no
// projeto inteiro (o antigo só olhava app/ e pages/).
const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    // Regras do React Compiler, que chegaram como erro no
    // eslint-plugin-react-hooks 7. O site não usa o compilador e o código é
    // anterior a elas: ficam como aviso até cada tela ser revista.
    rules: {
      "react-hooks/immutability": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/static-components": "warn",
    },
  },
  {
    // Arquivos antigos que o `next lint` não alcançava.
    files: ["context/CartContext.tsx", "services/api-consume.ts"],
    rules: { "@typescript-eslint/no-explicit-any": "warn" },
  },
  globalIgnores([".next/**", "out/**", "build/**", "next-env.d.ts", "test-results/**", "playwright-report/**", "graphify-out/**"]),
]);

export default eslintConfig;
