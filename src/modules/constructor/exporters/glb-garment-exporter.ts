export interface GarmentVertex {
  x: number;
  y: number;
  z: number;
  nx?: number;
  ny?: number;
  nz?: number;
  u?: number;
  v?: number;
}

export interface GarmentMeshExportData {
  title: string;
  category: string;
  colorHex?: string;
  vertices: GarmentVertex[];
  indices: number[];
}

export interface SceneMeshInput {
  name: string;
  vertices: GarmentVertex[];
  indices: number[];
  colorHex?: string;
  roughnessFactor?: number;
  metallicFactor?: number;
  doubleSided?: boolean;
  /** Optional per-vertex RGBA colors (length = vertices.length * 4, values 0..1) */
  vertexColors?: Float32Array | number[];
}

export class GlbGarmentExporter {
  /**
   * Generates a multi-mesh Khronos glTF 2.0 Binary (.glb) scene (e.g. Parametric Avatar + Draped Cloth).
   * Supports per-vertex COLOR_0 (strain heatmap) and per-mesh PBR materials.
   */
  public static generateSceneGlb(meshesInput: SceneMeshInput[], generatorLabel?: string): Buffer {
    const validMeshes = meshesInput.filter((m) => m.vertices.length >= 3 && m.indices.length >= 3);
    if (validMeshes.length === 0) {
      return this.generateGlb({ title: "Fallback", category: "SKIRT", vertices: [], indices: [] });
    }

    const binChunks: Buffer[] = [];
    let byteOffset = 0;

    const bufferViews: any[] = [];
    const accessors: any[] = [];
    const gltfMeshes: any[] = [];
    const materials: any[] = [];
    const nodes: any[] = [];

    const appendAligned = (buf: Buffer, target: number): { bufferViewIndex: number; byteLength: number } => {
      const viewIndex = bufferViews.length;
      bufferViews.push({
        buffer: 0,
        byteOffset,
        byteLength: buf.length,
        target,
      });
      binChunks.push(buf);
      byteOffset += buf.length;
      const rem = buf.length % 4;
      if (rem !== 0) {
        const pad = Buffer.alloc(4 - rem);
        binChunks.push(pad);
        byteOffset += pad.length;
      }
      return { bufferViewIndex: viewIndex, byteLength: buf.length };
    };

    for (let mIdx = 0; mIdx < validMeshes.length; mIdx++) {
      const m = validMeshes[mIdx];
      const vCount = m.vertices.length;
      const iCount = m.indices.length;

      const posBuf = Buffer.alloc(vCount * 12);
      const normBuf = Buffer.alloc(vCount * 12);
      const uvBuf = Buffer.alloc(vCount * 8);

      let minX = Infinity, minY = Infinity, minZ = Infinity;
      let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

      for (let i = 0; i < vCount; i++) {
        const v = m.vertices[i];
        const x = Number.isFinite(v.x) ? v.x : 0;
        const y = Number.isFinite(v.y) ? v.y : 0;
        const z = Number.isFinite(v.z) ? v.z : 0;
        minX = Math.min(minX, x); maxX = Math.max(maxX, x);
        minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        minZ = Math.min(minZ, z); maxZ = Math.max(maxZ, z);

        posBuf.writeFloatLE(x, i * 12);
        posBuf.writeFloatLE(y, i * 12 + 4);
        posBuf.writeFloatLE(z, i * 12 + 8);

        normBuf.writeFloatLE(Number.isFinite(v.nx) ? (v.nx as number) : 0, i * 12);
        normBuf.writeFloatLE(Number.isFinite(v.ny) ? (v.ny as number) : 0, i * 12 + 4);
        normBuf.writeFloatLE(Number.isFinite(v.nz) ? (v.nz as number) : 1, i * 12 + 8);

        uvBuf.writeFloatLE(Number.isFinite(v.u) ? (v.u as number) : 0, i * 8);
        uvBuf.writeFloatLE(Number.isFinite(v.v) ? (v.v as number) : 0, i * 8 + 4);
      }

      const posView = appendAligned(posBuf, 34962);
      const posAcc = accessors.length;
      accessors.push({
        bufferView: posView.bufferViewIndex,
        byteOffset: 0,
        componentType: 5126,
        count: vCount,
        type: "VEC3",
        min: [minX, minY, minZ],
        max: [maxX, maxY, maxZ],
      });

      const normView = appendAligned(normBuf, 34962);
      const normAcc = accessors.length;
      accessors.push({
        bufferView: normView.bufferViewIndex,
        byteOffset: 0,
        componentType: 5126,
        count: vCount,
        type: "VEC3",
      });

      const uvView = appendAligned(uvBuf, 34962);
      const uvAcc = accessors.length;
      accessors.push({
        bufferView: uvView.bufferViewIndex,
        byteOffset: 0,
        componentType: 5126,
        count: vCount,
        type: "VEC2",
      });

      const attributes: Record<string, number> = {
        POSITION: posAcc,
        NORMAL: normAcc,
        TEXCOORD_0: uvAcc,
      };

      // Optional per-vertex COLOR_0 (e.g., strain heatmap)
      const hasVertexColors = m.vertexColors && m.vertexColors.length === vCount * 4;
      if (hasVertexColors && m.vertexColors) {
        const colBuf = Buffer.alloc(vCount * 16);
        for (let i = 0; i < vCount * 4; i++) {
          colBuf.writeFloatLE(m.vertexColors[i], i * 4);
        }
        const colView = appendAligned(colBuf, 34962);
        const colAcc = accessors.length;
        accessors.push({
          bufferView: colView.bufferViewIndex,
          byteOffset: 0,
          componentType: 5126,
          count: vCount,
          type: "VEC4",
        });
        attributes.COLOR_0 = colAcc;
      }

      const useUint32 = vCount > 65535;
      const indBuf = Buffer.alloc(iCount * (useUint32 ? 4 : 2));
      for (let i = 0; i < iCount; i++) {
        if (useUint32) indBuf.writeUInt32LE(m.indices[i], i * 4);
        else indBuf.writeUInt16LE(m.indices[i], i * 2);
      }
      const indView = appendAligned(indBuf, 34963);
      const indAcc = accessors.length;
      accessors.push({
        bufferView: indView.bufferViewIndex,
        byteOffset: 0,
        componentType: useUint32 ? 5125 : 5123,
        count: iCount,
        type: "SCALAR",
      });

      let r = 1.0, g = 1.0, b = 1.0;
      if (!hasVertexColors) {
        r = 0.72; g = 0.49; b = 0.47;
        if (m.colorHex && m.colorHex.startsWith("#") && m.colorHex.length >= 7) {
          r = parseInt(m.colorHex.slice(1, 3), 16) / 255.0;
          g = parseInt(m.colorHex.slice(3, 5), 16) / 255.0;
          b = parseInt(m.colorHex.slice(5, 7), 16) / 255.0;
        }
      }

      const matIdx = materials.length;
      materials.push({
        name: `${m.name}_Material`,
        pbrMetallicRoughness: {
          baseColorFactor: [r, g, b, 1.0],
          metallicFactor: m.metallicFactor ?? 0.04,
          roughnessFactor: m.roughnessFactor ?? 0.85,
        },
        doubleSided: m.doubleSided ?? true,
      });

      gltfMeshes.push({
        name: m.name,
        primitives: [
          {
            attributes,
            indices: indAcc,
            material: matIdx,
            mode: 4,
          },
        ],
      });

      nodes.push({ mesh: mIdx, name: m.name });
    }

    const binBuffer = Buffer.concat(binChunks);
    const gltf = {
      asset: {
        version: "2.0",
        generator: generatorLabel || "LEKALOZHIYDE-XPBD-Cloth-Engine-v2.3",
      },
      scene: 0,
      scenes: [{ nodes: nodes.map((_, idx) => idx) }],
      nodes,
      meshes: gltfMeshes,
      materials,
      accessors,
      bufferViews,
      buffers: [{ byteLength: binBuffer.length }],
    };

    let jsonBuffer = Buffer.from(JSON.stringify(gltf), "utf8");
    const jsonRem = jsonBuffer.length % 4;
    if (jsonRem !== 0) {
      jsonBuffer = Buffer.concat([jsonBuffer, Buffer.from(" ".repeat(4 - jsonRem), "utf8")]);
    }

    const totalLength = 12 + 8 + jsonBuffer.length + 8 + binBuffer.length;
    const glbHeader = Buffer.alloc(12);
    glbHeader.writeUInt32LE(0x46546c67, 0);
    glbHeader.writeUInt32LE(2, 4);
    glbHeader.writeUInt32LE(totalLength, 8);

    const jsonChunkHeader = Buffer.alloc(8);
    jsonChunkHeader.writeUInt32LE(jsonBuffer.length, 0);
    jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4);

    const binChunkHeader = Buffer.alloc(8);
    binChunkHeader.writeUInt32LE(binBuffer.length, 0);
    binChunkHeader.writeUInt32LE(0x004e4942, 4);

    return Buffer.concat([glbHeader, jsonChunkHeader, jsonBuffer, binChunkHeader, binBuffer]);
  }
  /**
   * Generates a fully compliant Khronos glTF 2.0 Binary (.glb) file
   */
  public static generateGlb(data: GarmentMeshExportData): Buffer {
    const vertices = data.vertices || [];
    const indices = data.indices || [];

    // Fallback if empty: generate a stylized garment torso form
    const finalVerts: GarmentVertex[] = vertices.length >= 3 ? vertices : [
      { x: -0.25, y: 1.1, z: 0.1, nx: 0, ny: 0, nz: 1, u: 0, v: 1 },
      { x: 0.25, y: 1.1, z: 0.1, nx: 0, ny: 0, nz: 1, u: 1, v: 1 },
      { x: 0.20, y: 0.4, z: 0.08, nx: 0, ny: 0, nz: 1, u: 1, v: 0 },
      { x: -0.20, y: 0.4, z: 0.08, nx: 0, ny: 0, nz: 1, u: 0, v: 0 },
    ];

    const finalIndices: number[] = indices.length >= 3 ? indices : [0, 2, 1, 0, 3, 2];

    const vertCount = finalVerts.length;
    const indexCount = finalIndices.length;

    // Binary buffers
    // Positions: vertCount * 3 floats (12 bytes per vertex)
    const posBuffer = Buffer.alloc(vertCount * 12);
    // Normals: vertCount * 3 floats (12 bytes per vertex)
    const normBuffer = Buffer.alloc(vertCount * 12);
    // TexCoords: vertCount * 2 floats (8 bytes per vertex)
    const uvBuffer = Buffer.alloc(vertCount * 8);
    // Indices: indexCount * uint16 (2 bytes per index)
    const indBuffer = Buffer.alloc(indexCount * 2);

    let minX = Infinity, minY = Infinity, minZ = Infinity;
    let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;

    for (let i = 0; i < vertCount; i++) {
      const v = finalVerts[i];
      minX = Math.min(minX, v.x); maxX = Math.max(maxX, v.x);
      minY = Math.min(minY, v.y); maxY = Math.max(maxY, v.y);
      minZ = Math.min(minZ, v.z); maxZ = Math.max(maxZ, v.z);

      posBuffer.writeFloatLE(v.x, i * 12);
      posBuffer.writeFloatLE(v.y, i * 12 + 4);
      posBuffer.writeFloatLE(v.z, i * 12 + 8);

      normBuffer.writeFloatLE(v.nx || 0, i * 12);
      normBuffer.writeFloatLE(v.ny || 0, i * 12 + 4);
      normBuffer.writeFloatLE(v.nz || 1, i * 12 + 8);

      uvBuffer.writeFloatLE(v.u || 0, i * 8);
      uvBuffer.writeFloatLE(v.v || 0, i * 8 + 4);
    }

    for (let i = 0; i < indexCount; i++) {
      indBuffer.writeUInt16LE(finalIndices[i], i * 2);
    }

    // Align indices buffer to 4 bytes if needed
    const paddedIndBuffer = indBuffer.length % 4 !== 0 
      ? Buffer.concat([indBuffer, Buffer.alloc(4 - (indBuffer.length % 4))])
      : indBuffer;

    const binBuffer = Buffer.concat([posBuffer, normBuffer, uvBuffer, paddedIndBuffer]);

    const posByteLength = posBuffer.length;
    const normByteLength = normBuffer.length;
    const uvByteLength = uvBuffer.length;
    const indByteLength = indBuffer.length;

    const posOffset = 0;
    const normOffset = posByteLength;
    const uvOffset = posOffset + posByteLength + normByteLength;
    const indOffset = uvOffset + uvByteLength;

    // Parse color
    let r = 0.72, g = 0.49, b = 0.47; // Default Terracotta #B77D78
    if (data.colorHex && data.colorHex.startsWith("#") && data.colorHex.length >= 7) {
      r = parseInt(data.colorHex.slice(1, 3), 16) / 255.0;
      g = parseInt(data.colorHex.slice(3, 5), 16) / 255.0;
      b = parseInt(data.colorHex.slice(5, 7), 16) / 255.0;
    }

    // glTF JSON metadata
    const gltf = {
      asset: {
        version: "2.0",
        generator: "CLO3D / LEKALOZHIYDE-Garment-Constructor-v2.0",
      },
      scene: 0,
      scenes: [{ nodes: [0] }],
      nodes: [{ mesh: 0, name: data.title || "Garment" }],
      meshes: [
        {
          name: data.title || "GarmentMesh",
          primitives: [
            {
              attributes: {
                POSITION: 0,
                NORMAL: 1,
                TEXCOORD_0: 2,
              },
              indices: 3,
              material: 0,
              mode: 4, // TRIANGLES
            },
          ],
        },
      ],
      materials: [
        {
          name: "FabricMaterial",
          pbrMetallicRoughness: {
            baseColorFactor: [r, g, b, 1.0],
            metallicFactor: 0.05,
            roughnessFactor: 0.85,
          },
          doubleSided: true,
        },
      ],
      accessors: [
        // 0: POSITION
        {
          bufferView: 0,
          byteOffset: 0,
          componentType: 5126, // FLOAT
          count: vertCount,
          type: "VEC3",
          min: [minX, minY, minZ],
          max: [maxX, maxY, maxZ],
        },
        // 1: NORMAL
        {
          bufferView: 1,
          byteOffset: 0,
          componentType: 5126,
          count: vertCount,
          type: "VEC3",
        },
        // 2: TEXCOORD_0
        {
          bufferView: 2,
          byteOffset: 0,
          componentType: 5126,
          count: vertCount,
          type: "VEC2",
        },
        // 3: INDICES
        {
          bufferView: 3,
          byteOffset: 0,
          componentType: 5123, // UNSIGNED_SHORT
          count: indexCount,
          type: "SCALAR",
        },
      ],
      bufferViews: [
        // 0: POSITIONS
        { buffer: 0, byteOffset: posOffset, byteLength: posByteLength, target: 34962 },
        // 1: NORMALS
        { buffer: 0, byteOffset: normOffset, byteLength: normByteLength, target: 34962 },
        // 2: TEXCOORDS
        { buffer: 0, byteOffset: uvOffset, byteLength: uvByteLength, target: 34962 },
        // 3: INDICES
        { buffer: 0, byteOffset: indOffset, byteLength: indByteLength, target: 34963 },
      ],
      buffers: [
        {
          byteLength: binBuffer.length,
        },
      ],
    };

    const jsonStr = JSON.stringify(gltf);
    let jsonBuffer = Buffer.from(jsonStr, "utf8");

    // glTF chunk alignment: must be multiple of 4 bytes, padded with spaces (0x20)
    const jsonRemainder = jsonBuffer.length % 4;
    if (jsonRemainder !== 0) {
      const padding = 4 - jsonRemainder;
      jsonBuffer = Buffer.concat([jsonBuffer, Buffer.from(" ".repeat(padding), "utf8")]);
    }

    const jsonChunkLength = jsonBuffer.length;
    const binChunkLength = binBuffer.length;

    // Total GLB length = 12 (Header) + 8 (JSON chunk header) + jsonChunkLength + 8 (BIN chunk header) + binChunkLength
    const totalLength = 12 + 8 + jsonChunkLength + 8 + binChunkLength;

    const glbHeader = Buffer.alloc(12);
    glbHeader.writeUInt32LE(0x46546c67, 0); // "glTF"
    glbHeader.writeUInt32LE(2, 4); // version = 2
    glbHeader.writeUInt32LE(totalLength, 8);

    const jsonChunkHeader = Buffer.alloc(8);
    jsonChunkHeader.writeUInt32LE(jsonChunkLength, 0);
    jsonChunkHeader.writeUInt32LE(0x4e4f534a, 4); // "JSON"

    const binChunkHeader = Buffer.alloc(8);
    binChunkHeader.writeUInt32LE(binChunkLength, 0);
    binChunkHeader.writeUInt32LE(0x004e4942, 4); // "BIN\0"

    return Buffer.concat([
      glbHeader,
      jsonChunkHeader,
      jsonBuffer,
      binChunkHeader,
      binBuffer,
    ]);
  }
}
