# install_model.ps1 — Remplace le modèle NER par la nouvelle version fine-tunée
# Exécuter depuis la racine du projet (temporal-atlas) après avoir téléchargé ner_model_final.zip

$ZIP      = "$env:USERPROFILE\Downloads\ner_model_final.zip"
$MODEL_DIR = "backend-nlp\app\models\ner_model"

if (-not (Test-Path $ZIP)) {
    Write-Host "ERREUR : $ZIP introuvable. Télécharge d'abord le zip depuis Colab." -ForegroundColor Red
    exit 1
}

Write-Host "Nettoyage de l'ancien modèle..." -ForegroundColor Yellow
Remove-Item "$MODEL_DIR\rng_state.pth"       -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\scaler.pt"           -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\scheduler.pt"        -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\trainer_state.json"  -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\tokenizer (1).json"  -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\tokenizer_config (1).json" -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\model.safetensors"   -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\config.json"         -ErrorAction SilentlyContinue
Remove-Item "$MODEL_DIR\training_args.bin"   -ErrorAction SilentlyContinue

Write-Host "Extraction du nouveau modèle..." -ForegroundColor Yellow
Expand-Archive -Path $ZIP -DestinationPath "$MODEL_DIR\..\temp_extract" -Force

$EXTRACTED = "$MODEL_DIR\..\temp_extract\final"
Copy-Item "$EXTRACTED\*" -Destination $MODEL_DIR -Force
Remove-Item "$MODEL_DIR\..\temp_extract" -Recurse -Force

Write-Host "Modèle installé. Fichiers présents :" -ForegroundColor Green
Get-ChildItem $MODEL_DIR | Select-Object Name, @{N="Ko";E={[math]::Round($_.Length/1KB)}}
