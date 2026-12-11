import sys, json
def main():
    job = json.loads(sys.argv[1])
    import torch
    from parler_tts import ParlerTTSForConditionalGeneration
    from transformers import AutoTokenizer
    import soundfile as sf
    model_id = job["model"]; device = "cuda" if torch.cuda.is_available() else "cpu"
    model = ParlerTTSForConditionalGeneration.from_pretrained(model_id).to(device)
    tokenizer = AutoTokenizer.from_pretrained(model_id)
    description_tokenizer = AutoTokenizer.from_pretrained(model.config.text_encoder._name_or_path)
    speaker = job.get("speaker") or "Rohit"
    description = (speaker + " speaks in Hindi with a clear, natural voice, moderate speed and pitch. "
                   "The recording is of very high quality with no background noise.")
    di = description_tokenizer(description, return_tensors="pt").to(device)
    pi = tokenizer(job["text"], return_tensors="pt").to(device)
    gen = model.generate(input_ids=di.input_ids, attention_mask=di.attention_mask,
                         prompt_input_ids=pi.input_ids, prompt_attention_mask=pi.attention_mask)
    audio = gen.cpu().numpy().squeeze()
    sf.write(job["out"], audio, model.config.sampling_rate)
    print(json.dumps({"ok": True, "sr": model.config.sampling_rate, "out": job["out"]}))
if __name__ == "__main__": main()
