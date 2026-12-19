/** Compiles and links a WebGL2 program, or says what is wrong with it. */
export function createProgram(gl: WebGL2RenderingContext, vertex: string, fragment: string): WebGLProgram {
  const program = gl.createProgram();
  const shaders = [
    [gl.VERTEX_SHADER, vertex],
    [gl.FRAGMENT_SHADER, fragment],
  ].map(([type, source]) => {
    const shader = gl.createShader(type as number);
    if (!shader) throw new Error('Could not create a shader');
    gl.shaderSource(shader, source as string);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    return shader;
  });
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const why = shaders.map((s) => gl.getShaderInfoLog(s)).join('\n');
    throw new Error(`Shader failed: ${gl.getProgramInfoLog(program)}\n${why}`);
  }
  for (const s of shaders) gl.deleteShader(s);
  return program;
}
