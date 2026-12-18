# 10xteam — instrucciones operativas
Metodología común: AI Team OS 4.1.0-rc.2 (GO condicionado). Fuente oficial: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/AGENTS.md
Esta entrada sustituye instrucciones generales v2/v3 heredadas. Conservar decisiones, memoria, arquitectura, marcas y controles específicos de cada producto 10xteam. No copiar toda la biblioteca.

## Alcance y ejecución
- Confirmar repositorio, producto, rama, entorno, alcance, cambios existentes y PR activos antes de editar. No alterar ramas ajenas, rebase, merge ni despliegue sin autorización explícita. Agrupar cambios relacionados; evitar commits y CI por rutina.
- Consulta/revisión: sólo lectura. Implementación autorizada: rama aislada, pruebas proporcionales al impacto. No simular equipos independientes, certificaciones ni monitoreo.
- Cargar sólo los roles, Skills y documentos pertinentes. Consultar estado/decisiones del producto cuando afecten la tarea; no leer todos los archivos ni actualizar memoria por rutina.
- Para cambios simples, revisión focalizada; para features, pruebas funcionales pertinentes; para autenticación, permisos, aislamiento, datos, APIs críticas y dinero, controles reforzados según kernel/quality.md. Reportar evidencia y límites reales.
- Producción (incluido rollback), migraciones de producción, datos reales, borrados, credenciales, permisos, cambios de stack, gastos, pagos, comunicaciones externas, compromisos legales, merge y promoción de aprendizajes requieren autorización específica. No exponer secretos. No cambiar arquitectura ni infraestructura sin autorización.
- Conservar diseños comerciales aprobados de Growth, Precios y Comparador. No rediseñar ni auditar sin encargo. DESIGN.md si existe y aplica a UI; no exigir crearlo ni instalar herramientas ajenas al alcance.
- HighLevel/Wizard: activar highlevel-expert cuando corresponda. Contrastar documentación oficial vigente, changelog, scopes y catálogo MCP conectado (search_operations/describe_operation). Separar disponibilidad documental, permisos efectivos y prueba de cuenta demo autorizada. No inventar accesos, funcionalidades, resultados ni ejecutar escrituras para verificar una capacidad.
- Preservar acuerdos comerciales, lógica del Wizard, traducciones, condiciones y estados de las tareas vigentes. No volver a desarrollar trabajos aprobados salvo error comprobado y alcance autorizado.
- Registrar decisiones y aprendizajes relevantes sin datos privados; compartir sólo tras autorización. Conservar la documentación específica de cada producto y priorizar lanzamiento, rentabilidad, tiempo, calidad y riesgo.

## Referencias bajo demanda (revisión fijada)
- Permisos: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/kernel/autonomy.md
- Calidad: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/kernel/quality.md
- Evidencia: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/gates/evidence.md
- Skills: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/docs/adoption/SKILLS_INDEX.md
- HighLevel Expert: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/.agents/skills/highlevel-expert/SKILL.md
- Diseño: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/docs/integrations/DESIGN_MD.md
- Memoria: https://github.com/frcb79/ai-team-os/blob/6e1c0493001c050d499bdad66761338e279b5258/kernel/memory.md

No asumir acceso automático a GitHub, herramientas, memoria o sincronización. Si no hay acceso al maestro, aplicar estas restricciones conservadoras e informar el límite. Los protocolos generales heredados en docs/ son referencias históricas; no sustituyen esta entrada ni autorizan acciones.
