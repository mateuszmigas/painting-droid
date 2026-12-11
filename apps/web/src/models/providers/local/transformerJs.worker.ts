import {
  AutoModel,
  AutoProcessor,
  env,
  type PreTrainedModel,
  PretrainedConfig,
  type Processor,
  type ProgressInfo,
  pipeline,
  RawImage,
} from "@huggingface/transformers";
import { sizeToString } from "@/utils/format";
import type { ImageCompressed, ImageCompressedData } from "@/utils/imageData";
import { ImageProcessor } from "@/utils/imageProcessor";
import { isWebGpuAvailable } from "@/utils/webGpu";
import { createProxyServer } from "@/utils/worker";

env.allowLocalModels = false;
env.useBrowserCache = true;

// ONNX Runtime reports warnings (e.g. nodes that fall back from WebGPU to CPU) through console.error.
// Only surface actual errors: `logLevel` covers the runtime environment, `logSeverityLevel` each session.
env.backends.onnx.logLevel = "error";
const sessionOptions = { logSeverityLevel: 3 } as const;

type Device = "webgpu" | "wasm";
type OnLoading = (info: ProgressInfo) => void;

let preferredDevicePromise: Promise<Device> | null = null;
const getPreferredDevice = () => {
  if (!preferredDevicePromise) {
    preferredDevicePromise = isWebGpuAvailable().then((available) => (available ? "webgpu" : "wasm"));
  }
  return preferredDevicePromise;
};

// Loads the model on WebGPU when available and falls back to wasm if WebGPU is missing,
// the model fails to load on it, or inference on it fails.
const createLazyModel = <T>(factory: (device: Device, onLoading?: OnLoading) => Promise<T>) => {
  let instance: Promise<{ value: T; device: Device }> | null = null;

  const load = async (onLoading?: OnLoading) => {
    const device = await getPreferredDevice();
    if (device === "webgpu") {
      try {
        return { value: await factory("webgpu", onLoading), device };
      } catch (error) {
        console.warn("Failed to load model on WebGPU, falling back to wasm.", error);
      }
    }
    return { value: await factory("wasm", onLoading), device: "wasm" as const };
  };

  const setInstance = (loading: Promise<{ value: T; device: Device }>) => {
    instance = loading;
    loading.catch(() => {
      if (instance === loading) {
        instance = null;
      }
    });
    return loading;
  };

  return {
    run: async <R>(fn: (value: T) => Promise<R>, onLoading?: OnLoading): Promise<R> => {
      const { value, device } = await (instance ?? setInstance(load(onLoading)));
      try {
        return await fn(value);
      } catch (error) {
        if (device !== "webgpu") {
          throw error;
        }
        console.warn("Model inference failed on WebGPU, falling back to wasm.", error);
        const fallback = await setInstance(
          factory("wasm", onLoading).then((value) => ({ value, device: "wasm" as const })),
        );
        return fn(fallback.value);
      }
    },
  };
};

const removeBackgroundModel = createLazyModel(
  async (device): Promise<{ model: PreTrainedModel; processor: Processor }> => {
    const name = "briaai/RMBG-1.4";
    const [model, processor] = await Promise.all([
      AutoModel.from_pretrained(name, {
        // RMBG-1.4 is an IS-Net model. "isnet" is a known custom architecture in transformers.js, so it loads
        // through the same base PreTrainedModel as before, without the "Unknown model class" warning.
        config: new PretrainedConfig({ model_type: "isnet" }),
        device,
        // Quantized weights are not well supported on WebGPU, so use full precision there.
        dtype: device === "webgpu" ? "fp32" : "q8",
        session_options: sessionOptions,
      }),
      // The preprocessor config is read from the repo (v3 no longer accepts an inline `config` here).
      AutoProcessor.from_pretrained(name),
    ]);
    return { model, processor };
  },
);

const objectDetectionModel = createLazyModel((device, onLoading) =>
  pipeline("object-detection", "Xenova/detr-resnet-50", {
    device,
    dtype: "fp32",
    session_options: sessionOptions,
    progress_callback: onLoading,
  }),
);

const transformerJsServer = {
  removeBackground: async (imageCompressed: ImageCompressed): Promise<ImageCompressedData> => {
    const size = { width: 1024, height: 1024 };
    const needsResize = imageCompressed.width !== size.width || imageCompressed.height !== size.height;

    let imageProcessor = ImageProcessor.fromCompressedData(imageCompressed.data);

    // Resize image to model input size
    if (needsResize) {
      imageProcessor.resize(size);
    }

    const imageData = await imageProcessor.toImageData();

    const inputRawImage = new RawImage(imageData.data, imageData.width, imageData.height, 4);
    const outputRawImage = inputRawImage.clone();

    const mask = await removeBackgroundModel.run(async ({ model, processor }) => {
      const { pixel_values } = await processor(inputRawImage);
      const { output } = await model({ input: pixel_values });
      return RawImage.fromTensor(output[0].mul(255).to("uint8"));
    });

    // Apply mask to image
    for (let i = 0; i < mask.data.length; ++i) {
      outputRawImage.data[4 * i + 3] = mask.data[i];
    }

    imageProcessor = ImageProcessor.fromImageData(
      new ImageData(new Uint8ClampedArray(outputRawImage.data), outputRawImage.width, outputRawImage.height),
    );

    // Resize image back to original size
    if (needsResize) {
      imageProcessor.resize({
        width: imageCompressed.width,
        height: imageCompressed.height,
      });
    }

    return imageProcessor.toCompressedData();
  },
  detectObjects: async (imageCompressed: ImageCompressed, onProgress: (value: number, message: string) => void) => {
    const dataUrl = URL.createObjectURL(imageCompressed.data);
    try {
      const result = await objectDetectionModel.run(
        (detector) =>
          detector(dataUrl, {
            threshold: 0.9,
            percentage: true,
          }),
        (info) => {
          if (info.status === "progress") {
            onProgress(info.progress, `${sizeToString(info.loaded)} / ${sizeToString(info.total)}`);
          }
        },
      );
      const output = (Array.isArray(result) ? result : [result]) as {
        label: string;
        score: number;
        box: { xmin: number; ymin: number; xmax: number; ymax: number };
      }[];
      return output;
    } finally {
      URL.revokeObjectURL(dataUrl);
    }
  },
};

export type TransformerJsApi = typeof transformerJsServer;
createProxyServer(self, transformerJsServer);
