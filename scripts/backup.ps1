$ErrorActionPreference = "Stop"

$fecha = Get-Date -Format "yyyyMMdd-HHmmss"

$destino = "C:\DocEditor-Backups"
$proyecto = "C:\doc-editor-app"

$baseDatos = "doc_editor"
$mysqlDefaults = "C:\doc-editor-secrets\mysql-backup.cnf"

$carpeta = Join-Path $destino $fecha

New-Item -ItemType Directory -Force -Path $carpeta | Out-Null

try {

    Write-Host "Iniciando respaldo..."

    # RESPALDAR MYSQL

    $sql = Join-Path $carpeta "database.sql"

    $mysqlArgs = @(
        "--defaults-extra-file=$mysqlDefaults"
        "--single-transaction"
        "--routines"
        "--triggers"
        "--events"
        "--no-tablespaces"
        "--result-file=$sql"
        $baseDatos
    )

    $mysqldump = "C:\xampp\mysql\bin\mysqldump.exe"

    if (!(Test-Path $mysqldump)) {
        throw "No se encontro mysqldump.exe."
    }

    & $mysqldump @mysqlArgs

    if ($LASTEXITCODE -ne 0) {
        throw "Error al ejecutar mysqldump."
    }

    if (!(Test-Path $sql) -or
        (Get-Item $sql).Length -eq 0) {
        throw "El respaldo SQL esta vacio."
    }

    # RESPALDAR PDF

    $uploads = Join-Path $proyecto "public\uploads"
    $zip = Join-Path $carpeta "uploads.zip"

    if (!(Test-Path $uploads)) {
        throw "No existe la carpeta uploads."
    }

    Compress-Archive `
        -Path $uploads `
        -DestinationPath $zip `
        -CompressionLevel Optimal

    if (!(Test-Path $zip)) {
        throw "No se genero el ZIP."
    }

    # RESPALDAR MIGRACIONES

    $migraciones = Join-Path $proyecto "prisma\migrations"

    if (Test-Path $migraciones) {
        Compress-Archive `
            -Path $migraciones `
            -DestinationPath (Join-Path $carpeta "migrations.zip")
    }

    # REGISTRAR EXITO

    "Respaldo exitoso: $(Get-Date)" |
        Out-File (Join-Path $carpeta "backup.log")

    Write-Host "Respaldo completado correctamente."

    # ELIMINAR RESPALDOS CON MAS DE 30 DIAS

    $fechaLimite = (Get-Date).AddDays(-30)

    Get-ChildItem $destino -Directory |
        Where-Object {
            $_.Name -match '^\d{8}-\d{6}$' -and
            $_.CreationTime -lt $fechaLimite
        } |
        Remove-Item -Recurse -Force

}
catch {

    "Error: $($_.Exception.Message)" |
        Out-File (Join-Path $carpeta "backup.log")

    Write-Error $_

    exit 1
}