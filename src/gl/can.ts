/** Can this browser draw 3D at all? Asked before the big 3D part is fetched. */
export const canRender = (() => { let v: boolean | null = null; return () => (v ??= (() => { try { const c = document.createElement('canvas'), g = c.getContext('webgl2'); g?.getExtension('WEBGL_lose_context')?.loseContext(); return !!g; } catch { return false; } })()); })();
