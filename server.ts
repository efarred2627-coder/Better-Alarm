import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import { GoogleGenAI } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

const SOUND_BLUEPRINT_SCHEMA = {
  type: 'object',
  properties: {
    title: {
      type: 'string',
      description: 'Nombre corto en español del sonido (2 a 4 palabras).',
    },
    category: {
      type: 'string',
      enum: ['naturaleza', 'ambiente', 'melodia', 'pulso'],
      description: 'Categoría principal del audio.',
    },
    summary: {
      type: 'string',
      description: 'Descripción breve de una frase sobre la textura sonora generada.',
    },
    durationSec: {
      type: 'number',
      description: 'Duración del bucle en segundos (entre 5 y 60).',
    },
    noiseLayers: {
      type: 'array',
      description: 'Entre 0 y 3 capas de ruido filtrado para modelar agua, viento, olas, fuego, tormenta o ambiente.',
      items: {
        type: 'object',
        properties: {
          type: { type: 'string', enum: ['white', 'pink', 'brown'] },
          filterType: { type: 'string', enum: ['lowpass', 'bandpass', 'highpass'] },
          baseFreq: { type: 'number', description: 'Frecuencia central o de corte en Hz (65 a 4500).' },
          q: { type: 'number', description: 'Resonancia Q del filtro (0.4 a 8.0).' },
          lfoRate: { type: 'number', description: 'Velocidad de modulación orgánica en Hz (0.04 a 1.6).' },
          lfoDepth: { type: 'number', description: 'Profundidad de barrido de frecuencia en Hz (20 a 1400).' },
          gain: { type: 'number', description: 'Volumen relativo de la capa (0.05 a 0.75).' },
        },
        required: ['type', 'filterType', 'baseFreq', 'q', 'lfoRate', 'lfoDepth', 'gain'],
      },
    },
    droplets: {
      type: 'object',
      description: 'Micro-eventos acústicos (gotas de agua, burbujas, chispas de hoguera, crujido de hojas, grillos o lluvia).',
      properties: {
        enabled: { type: 'boolean' },
        density: { type: 'number', description: 'Eventos por segundo (1 a 22).' },
        minFreq: { type: 'number', description: 'Frecuencia mínima en Hz (250 a 4200).' },
        maxFreq: { type: 'number', description: 'Frecuencia máxima en Hz (600 a 5800).' },
        decay: { type: 'number', description: 'Duración de cada evento en segundos (0.015 a 0.25).' },
        gain: { type: 'number', description: 'Volumen relativo (0.04 a 0.45).' },
        resonance: { type: 'number', description: 'Factor Q (2-5 para salpicaduras/hojas/fuego; 8-16 para gotas/burbujas/grillos).' },
      },
      required: ['enabled', 'density', 'minFreq', 'maxFreq', 'decay', 'gain', 'resonance'],
    },
    harmonicTones: {
      type: 'array',
      description: 'Hasta 5 tonos armónicos, campanas, cuencos, acordes o pulsos rítmicos (0 si es puro sonido natural).',
      items: {
        type: 'object',
        properties: {
          freq: { type: 'number', description: 'Frecuencia en Hz (75 a 1600).' },
          waveform: { type: 'string', enum: ['sine', 'triangle'] },
          gain: { type: 'number', description: 'Volumen (0.05 a 0.35).' },
          lfoRate: { type: 'number', description: 'Modulación suave en Hz (0.05 a 1.0).' },
          detune: { type: 'number', description: 'Desafinación cálida en cents (-15 a 15).' },
          intervalSec: { type: 'number', description: '0 para tono continuo, o intervalo en segundos (0.6 a 6) para campanas/notas.' },
          decay: { type: 'number', description: 'Decaimiento en segundos si intervalSec > 0 (0.3 a 4.0).' },
        },
        required: ['freq', 'waveform', 'gain', 'lfoRate', 'detune', 'intervalSec', 'decay'],
      },
    },
  },
  required: ['title', 'category', 'summary', 'durationSec', 'noiseLayers', 'droplets', 'harmonicTones'],
};

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '1mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true });
  });

  app.post('/api/ai/design-sound', async (req, res) => {
    const prompt = typeof req.body?.prompt === 'string' ? req.body.prompt.trim() : '';
    const mood = typeof req.body?.mood === 'string' ? req.body.mood.trim() : 'equilibrado';
    const requestedDuration = Math.max(5, Math.min(60, Number(req.body?.durationSec) || 15));

    if (!prompt) {
      res.status(400).json({ error: 'Describe el sonido que quieres crear.' });
      return;
    }

    if (!process.env.GEMINI_API_KEY) {
      res.status(503).json({
        error: 'Falta configurar GEMINI_API_KEY en el panel de Secrets para generar sonidos con IA.',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-3.5-flash-lite',
        system_instruction:
          'Eres un ingeniero acústico DSP experto en síntesis Web Audio (ruido brown/pink/white filtrado, LFOs orgánicos, micro-eventos estocásticos y síntesis armónica). ' +
          'Diseña recetas precisas, ricas y muy realistas según el pedido:\n' +
          '- Agua de río / arroyo: brown lowpass 360Hz + pink bandpass 1150Hz LFO 0.35Hz + droplets(enabled:true, density:15, 700-2500Hz, resonance:10, gain:0.22).\n' +
          '- Cascada: brown lowpass 220Hz gain:0.55 + pink bandpass 920Hz gain:0.34 + white highpass 3000Hz gain:0.14 + droplets(enabled:true, density:18, 900-3400Hz, resonance:5).\n' +
          '- Viento en árboles: pink bandpass 500Hz Q:2.2 lfoRate:0.15 lfoDepth:340 + brown lowpass 180Hz + droplets(enabled:true, density:6, 1900-4200Hz, decay:0.045, resonance:2.4).\n' +
          '- Olas del mar: brown lowpass 260Hz lfoRate:0.09 lfoDepth:180 gain:0.55 + pink bandpass 780Hz lfoRate:0.09 lfoDepth:480 gain:0.32.\n' +
          '- Hoguera / chimenea: brown lowpass 140Hz gain:0.32 + droplets(enabled:true, density:11, 1200-4600Hz, decay:0.02, resonance:3.2, gain:0.28).\n' +
          '- Grillos / noche: brown lowpass 180Hz gain:0.12 + droplets(enabled:true, density:7, 3600-4600Hz, decay:0.06, resonance:14, gain:0.2) + harmonicTones sutil.\n' +
          '- Tormenta: brown lowpass 110Hz lfoRate:0.08 lfoDepth:70 gain:0.6 + pink lowpass 1350Hz gain:0.35 + droplets lluvia density:18.\n' +
          '- Campanas / arpa / melodía: noiseLayer suave + 3 a 5 harmonicTones en escala pentatónica o armónica con intervalSec 1.2-4.0.\n' +
          `Usa exactamente durationSec: ${requestedDuration}. Ajusta intensidad según carácter "${mood}". Responde solo JSON válido.`,
        input: `Paisaje sonoro: "${prompt}" | Carácter: ${mood} | Duración: ${requestedDuration}s`,
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: SOUND_BLUEPRINT_SCHEMA,
        },
        generation_config: {
          thinking_level: 'minimal',
        },
        store: false,
      });

      const rawText = interaction.output_text?.trim();
      if (!rawText) {
        res.status(502).json({ error: 'La IA no devolvió una receta sonora válida.' });
        return;
      }

      const blueprint = JSON.parse(rawText);
      blueprint.durationSec = requestedDuration;
      res.json({ blueprint });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Error inesperado al generar el diseño sonoro.';
      console.error('AI sound design error:', err);
      res.status(500).json({ error: message });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Noctis server running on http://0.0.0.0:${port}`);
  });
}

createServer();
