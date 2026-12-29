"""Read the CORS list and the Compose service. No server is started."""

import ast
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

AGNO_DEFAULT_ORIGINS = [
    "http://localhost:3000",
    "https://agno.com",
    "https://www.agno.com",
    "https://app.agno.com",
    "https://os-stg.agno.com",
    "https://os.agno.com",
]
LOCAL_CONSOLE_ORIGIN = "http://127.0.0.1:3000"


def _string_list(node: ast.AST) -> list[str] | None:
    if not isinstance(node, (ast.List, ast.Tuple)):
        return None
    values: list[str] = []
    for item in node.elts:
        if not isinstance(item, ast.Constant) or not isinstance(item.value, str):
            return None
        values.append(item.value)
    return values


def cors_origins_passed_to_agentos() -> list[str]:
    tree = ast.parse((ROOT / "app" / "main.py").read_text(encoding="utf-8"))
    lists: dict[str, list[str]] = {}
    for node in tree.body:
        if not isinstance(node, ast.Assign) or len(node.targets) != 1:
            continue
        target = node.targets[0]
        if isinstance(target, ast.Name):
            values = _string_list(node.value)
            if values is not None:
                lists[target.id] = values
    for node in tree.body:
        if not isinstance(node, ast.Assign):
            continue
        value = node.value
        if not isinstance(value, ast.Call):
            continue
        func = value.func
        if not isinstance(func, ast.Name) or func.id != "AgentOS":
            continue
        for keyword in value.keywords:
            if keyword.arg != "cors_allowed_origins":
                continue
            if isinstance(keyword.value, ast.Name):
                return lists[keyword.value.id]
            direct = _string_list(keyword.value)
            if direct is not None:
                return direct
    raise AssertionError("AgentOS() does not receive cors_allowed_origins")


class LocalOperatorConsoleWiringTest(unittest.TestCase):
    def test_cors_list_keeps_every_agno_default(self) -> None:
        origins = cors_origins_passed_to_agentos()
        self.assertEqual(origins, [*AGNO_DEFAULT_ORIGINS, LOCAL_CONSOLE_ORIGIN])
        self.assertGreaterEqual(len(origins), len(AGNO_DEFAULT_ORIGINS))
        for origin in AGNO_DEFAULT_ORIGINS:
            self.assertIn(origin, origins)

    def test_authorization_flag_is_unchanged(self) -> None:
        source = (ROOT / "app" / "main.py").read_text(encoding="utf-8")
        self.assertIn('authorization=runtime_env != "dev"', source)
        self.assertNotIn("JWT_VERIFICATION_KEY", source)

    def test_compose_console_listens_on_loopback_publish(self) -> None:
        text = (ROOT / "compose.yaml").read_text(encoding="utf-8")
        start = text.index("  agentos-console:")
        block = text[start : text.index("\nnetworks:", start)]
        self.assertIn("0.0.0.0", block)
        self.assertIn("--port 3000", block)
        self.assertIn("127.0.0.1:3000:3000", block)
        self.assertIn("VITE_AGENTOS_URL: http://127.0.0.1:8000", block)

    def test_api_image_and_railway_do_not_add_the_frontend(self) -> None:
        dockerfile = (ROOT / "Dockerfile").read_text(encoding="utf-8").lower()
        railway = (ROOT / "railway.json").read_text(encoding="utf-8").lower()
        for name in ("console", "vite", "npm", "package.json"):
            self.assertNotIn(name, dockerfile)
            self.assertNotIn(name, railway)


if __name__ == "__main__":
    unittest.main()
