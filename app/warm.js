window.warm = (async () => {
  const gl = document.createElement('canvas').getContext('webgl2');
  const parallel = gl && gl.getExtension('KHR_parallel_shader_compile');
  if (!parallel) return;
  const started = performance.now();
  const programs = await (await fetch('programs.json')).json();
  const pending = programs.map((each) => {
    const program = gl.createProgram();
    for (const [type, source] of [[gl.VERTEX_SHADER, each.v], [gl.FRAGMENT_SHADER, each.f]]) {
      const shader = gl.createShader(type);
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    for (const [at, name] of each.a) gl.bindAttribLocation(program, at, name);
    gl.linkProgram(program);
    return program;
  });
  await new Promise((done) => {
    const look = () => pending.every((p) => gl.getProgramParameter(p, parallel.COMPLETION_STATUS_KHR)) ? done() : requestAnimationFrame(look);
    look();
  });
  window.warmed = Math.round(performance.now() - started);
})();
