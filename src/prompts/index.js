import { z } from 'zod';
import { logger } from '../utils/logger.js';

/**
 * Build one user-role text message — the standard MCP prompt return shape.
 * @param {string} text
 */
const userMessage = (text) => ({
  messages: [{ role: 'user', content: { type: 'text', text } }],
});

/**
 * Helper: turn Zod-shape into the MCP SDK's `argsSchema` shape (a plain object
 * of Zod field schemas).
 * @param {Record<string, import('zod').ZodTypeAny>} shape
 */
const args = (shape) => shape;

/**
 * Register every prompt template on the MCP server.
 *
 * Prompts are deliberately pure — they don't call the bridge. They generate
 * structured user-role messages that the LLM acts on by invoking tools.
 *
 * @param {import('@modelcontextprotocol/sdk/server/mcp.js').McpServer} server
 */
export const registerAllPrompts = (server) => {
  const log = logger();

  server.registerPrompt(
    'create_cinematic_lighting',
    {
      title: 'Cinematic Lighting Setup',
      description:
        'Plan and execute a 3-point or natural cinematic lighting rig (key/fill/rim) ' +
        'matching a desired mood.',
      argsSchema: args({
        mood: z
          .enum(['noir', 'warm-sunset', 'cold-tech', 'soft-portrait', 'dramatic-stage'])
          .describe('Overall mood of the lighting'),
        subject: z.string().describe('Name of the object to light'),
        intensity: z.enum(['low', 'medium', 'high']).default('medium'),
      }),
    },
    ({ mood, subject, intensity }) =>
      userMessage(
        `You are setting up cinematic lighting for the object named "${subject}" in Blender, ` +
          `with a "${mood}" mood at "${intensity}" intensity. Plan a 3-point rig:\n\n` +
          `1. Inspect the scene and the subject (use list_objects, get_object_info).\n` +
          `2. Create 3 lights (key, fill, rim) using create_light:\n` +
          `   - Key: dominant directional/area light angled ~45° from camera-side.\n` +
          `   - Fill: softer area light from the opposite side, ~30-40% of key energy.\n` +
          `   - Rim: from behind/above to separate subject from background.\n` +
          `3. Position each light intelligently relative to the subject's bounding box.\n` +
          `4. Use modify_light to fine-tune color temperatures appropriate to the mood.\n` +
          `5. Add an HDRI or sky in the world if the mood needs it.\n` +
          `6. Render a preview with viewport_render and report what you did.`,
      ),
  );

  server.registerPrompt(
    'generate_procedural_material',
    {
      title: 'Procedural Material',
      description:
        'Build a procedural material (no textures) using Principled BSDF and noise/voronoi nodes.',
      argsSchema: args({
        target: z.string().describe('Object that should receive the material'),
        material_kind: z
          .enum(['rough-metal', 'wood-planks', 'marble', 'rust', 'concrete', 'fabric'])
          .describe('Type of material to procedurally generate'),
        scale: z.number().positive().default(1.0).describe('Pattern scale multiplier'),
      }),
    },
    ({ target, material_kind, scale }) =>
      userMessage(
        `Create a procedural "${material_kind}" material in Blender (no image textures) and ` +
          `assign it to the object "${target}". Use scale=${scale}.\n\n` +
          `1. create_material with sensible base color and roughness for the kind.\n` +
          `2. edit_material_nodes to add Noise/Voronoi/ColorRamp/Bump nodes appropriate to "${material_kind}".\n` +
          `3. Connect nodes through ColorRamp into the Principled BSDF Base Color and ` +
          `ColorRamp into Roughness; route a noise into Bump → Normal.\n` +
          `4. apply_material to "${target}".\n` +
          `5. Render a preview and describe parameter ranges the user can tweak.`,
      ),
  );

  server.registerPrompt(
    'build_low_poly_environment',
    {
      title: 'Low-Poly Environment',
      description: 'Generate a small low-poly environment (terrain + props) of a given theme.',
      argsSchema: args({
        theme: z
          .enum(['forest', 'desert', 'snowy-mountain', 'sci-fi-base', 'island'])
          .describe('Environment theme'),
        size: z.number().positive().default(20).describe('Approximate world size in meters'),
        prop_count: z.number().int().min(0).max(200).default(30),
      }),
    },
    ({ theme, size, prop_count }) =>
      userMessage(
        `Build a low-poly "${theme}" environment of size ~${size}m with about ${prop_count} props.\n\n` +
          `1. Start with new_blend_file (factory settings) for a clean slate.\n` +
          `2. Create a plane of size ${size}, subdivide it, and add a Displace modifier with noise ` +
          `for terrain (use add_modifier).\n` +
          `3. Create simple flat-shaded materials for ground/water/foliage/rocks (create_material).\n` +
          `4. Use create_object + duplicate_object to scatter ${prop_count} props ` +
          `(trees/rocks/grass blades/etc.) appropriate to the theme.\n` +
          `5. Add a sun light and adjust the world background to a flat color.\n` +
          `6. Add a camera and frame_selected the scene.\n` +
          `7. Save with save_blend_file and render a preview.`,
      ),
  );

  server.registerPrompt(
    'optimize_scene_for_rendering',
    {
      title: 'Optimize Scene for Rendering',
      description:
        'Audit the scene for render performance and apply safe optimizations.',
      argsSchema: args({
        target_engine: z.enum(['CYCLES', 'BLENDER_EEVEE_NEXT']).default('CYCLES'),
        priority: z.enum(['speed', 'balance', 'quality']).default('balance'),
      }),
    },
    ({ target_engine, priority }) =>
      userMessage(
        `Audit the current Blender scene for render performance with target_engine=${target_engine} ` +
          `and priority=${priority}.\n\n` +
          `1. Read blender://stats/geometry and blender://render/settings.\n` +
          `2. Identify objects with extreme polygon counts; suggest decimate or LOD.\n` +
          `3. Apply modifiers that don't need to stay live (apply_modifier).\n` +
          `4. Tune samples, light bounces, denoiser per priority.\n` +
          `5. Disable unused passes; switch unused viewport shading to MATERIAL.\n` +
          `6. Report a before/after expected speedup and the changes you made.`,
      ),
  );

  server.registerPrompt(
    'setup_product_render_scene',
    {
      title: 'Product Render Scene',
      description: 'Set up a clean studio product render with backdrop, soft lighting, and camera.',
      argsSchema: args({
        product: z.string().describe('Object name of the product hero'),
        backdrop_color: z.string().default('#f6f6f6'),
        camera_height: z.number().default(1.0),
      }),
    },
    ({ product, backdrop_color, camera_height }) =>
      userMessage(
        `Set up a clean studio product render for the hero object "${product}".\n\n` +
          `1. Create a curved backdrop: a plane behind+below the product with a Bevel modifier ` +
          `to create the seamless cyclorama curve. Color it ${backdrop_color}.\n` +
          `2. Add a large area light as the key (above/front, soft). Add a smaller fill on the ` +
          `opposite side. Add a thin rim light from behind.\n` +
          `3. Add a camera at height ${camera_height}m, frame the product, set lens ~50-85mm, enable DoF.\n` +
          `4. Set render engine to CYCLES with denoising on.\n` +
          `5. Render at 2x resolution with viewport_render first, then a final render_scene.`,
      ),
  );

  server.registerPrompt(
    'create_animation_rig',
    {
      title: 'Animation Rig',
      description: 'Create a basic IK rig for an existing mesh (humanoid or simple machine).',
      argsSchema: args({
        target_mesh: z.string().describe('Mesh to rig'),
        rig_type: z.enum(['humanoid', 'quadruped', 'simple-arm', 'machine']).default('humanoid'),
      }),
    },
    ({ target_mesh, rig_type }) =>
      userMessage(
        `Create a "${rig_type}" rig for "${target_mesh}".\n\n` +
          `1. Inspect the mesh bounding box (get_object_info).\n` +
          `2. Add an armature (use execute_blender_operator with object.armature_add) and pose ` +
          `bones according to "${rig_type}".\n` +
          `3. Parent the mesh to the armature with automatic weights.\n` +
          `4. Add IK constraints to the appropriate bones.\n` +
          `5. Set a rest pose, then describe the bone hierarchy you produced.`,
      ),
  );

  server.registerPrompt(
    'generate_geometry_nodes_system',
    {
      title: 'Geometry Nodes System',
      description: 'Build a non-trivial Geometry Nodes setup (e.g. scatter, growth, lattice).',
      argsSchema: args({
        target_object: z.string().describe('Object that hosts the GN modifier'),
        system: z.enum(['scatter', 'growth', 'fence', 'rocks', 'cables']).default('scatter'),
        density: z.number().positive().default(1.0),
      }),
    },
    ({ target_object, system, density }) =>
      userMessage(
        `Build a Geometry Nodes "${system}" system on "${target_object}" with density factor ${density}.\n\n` +
          `1. create_geometry_nodes_setup with starter=GROUP_INPUT_OUTPUT.\n` +
          `2. modify_geometry_nodes to add the appropriate node graph for "${system}":\n` +
          `   - scatter: Distribute Points on Faces → Instance on Points → Realize Instances.\n` +
          `   - growth: Curve from Mesh → Resample → Animated factor → Set Position.\n` +
          `   - fence: Curve to Mesh + repeated Instance on Points along curve length.\n` +
          `   - rocks: Distribute + Random Rotation/Scale + Instance on Points.\n` +
          `   - cables: Curve Bezier + Resample + Curve Circle profile.\n` +
          `3. Expose user-tweakable inputs (density, scale jitter, seed) on the modifier.\n` +
          `4. Evaluate (evaluate_geometry_nodes) and verify visually.`,
      ),
  );

  server.registerPrompt(
    'create_stylized_environment',
    {
      title: 'Stylized Environment',
      description:
        'Create a stylized hand-painted-look environment using shaders, custom normals, and lighting.',
      argsSchema: args({
        style: z
          .enum(['ghibli', 'arcane', 'borderlands-cel', 'pixar-soft', 'painterly'])
          .describe('Visual style reference'),
        subject_focus: z
          .string()
          .default('whole-scene')
          .describe('Object to emphasize (or "whole-scene")'),
      }),
    },
    ({ style, subject_focus }) =>
      userMessage(
        `Create a stylized "${style}" environment, emphasizing "${subject_focus}".\n\n` +
          `1. Configure the world: pick a stylized sky color or HDRI suited to ${style}.\n` +
          `2. Author shaders that match the style:\n` +
          `   - cel/borderlands: Diffuse + ColorRamp on Shader-to-RGB for hard bands; ink outlines.\n` +
          `   - ghibli/painterly: Painted noise + soft shading + warm rim light.\n` +
          `   - arcane: high-contrast shadows, stylized normals, crisp specular highlights.\n` +
          `   - pixar-soft: soft shadows, subtle SSS, warm key light.\n` +
          `3. For each prop, edit materials accordingly and tweak lighting to match.\n` +
          `4. Set Cycles or Eevee depending on style and render a small preview.`,
      ),
  );

  log.info({ count: 8 }, 'registered prompts');
};
