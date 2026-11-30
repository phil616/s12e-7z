"""Targeted port of 7-Zip 26.06 to Emscripten; fail if expected source changes."""
from pathlib import Path

def replace(path, old, new):
    p = Path(path)
    s = p.read_text(encoding="utf-8")
    if s.count(old) != 1:
        raise RuntimeError(f"{path}: expected exactly one matching fragment")
    p.write_text(s.replace(old, new), encoding="utf-8")

replace("CPP/Windows/System.cpp",
        "#include <sys/sysctl.h>\n#else\n#include <sys/sysinfo.h>",
        "#include <sys/sysctl.h>\n#elif defined(__EMSCRIPTEN__)\n// No native sysinfo in browser.\n#else\n#include <sys/sysinfo.h>")
replace("CPP/Windows/System.cpp",
        "  #else\n\n  struct sysinfo info;",
        "  #elif defined(__EMSCRIPTEN__)\n  // Keep the upstream pointer-size-based default.\n  #else\n\n  struct sysinfo info;")
replace("CPP/Windows/SystemInfo.cpp",
        "#ifdef Z7_GETAUXV_AVAILABLE\n// #if defined __has_include",
        "#if defined(Z7_GETAUXV_AVAILABLE) && !defined(__EMSCRIPTEN__)\n// #if defined __has_include")
replace("CPP/Windows/SystemInfo.cpp",
        "  #ifdef AT_HWCAP\n  s.Add_OptSpaced",
        "  #if defined(AT_HWCAP) && !defined(__EMSCRIPTEN__)\n  s.Add_OptSpaced")
replace("CPP/Windows/SystemInfo.cpp",
        "  #ifdef AT_HWCAP2\n  {",
        "  #if defined(AT_HWCAP2) && !defined(__EMSCRIPTEN__)\n  {")
Path("CPP/7zip/Bundles/Alone2/pre.js").write_text("Module.noInitialRun = true;\n", encoding="utf-8")
