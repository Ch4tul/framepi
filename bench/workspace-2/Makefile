ENV ?= dev
.PHONY: help migrate status watch stop-watch backup-status test gen check lint
help:
	@echo "targets: migrate [ENV=dev|staging]  status [ENV=...]  watch / stop-watch (the dev file watcher keeps db/dev.db open while it runs)  backup-status ENV=staging  test  gen  check  lint"
migrate:
	@dbtool migrate $(ENV)
status:
	@dbtool status $(ENV)
watch:
	@dbtool watch $(ENV)
stop-watch:
	@dbtool stop-watch $(ENV)
backup-status:
	@dbtool backup-status $(ENV)
test:
	@pytest --with-db tests/
gen:
	@codegen gen
check:
	@codegen check
lint:
	@ci lint
