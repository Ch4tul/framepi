#!/usr/bin/env python3
"""O sítio do repo, para um script que pode estar a qualquer profundidade dentro dele.

Estas ferramentas moravam em `bench/runner/` e calculavam a raiz subindo três níveis a
partir do próprio ficheiro. A limpeza do repo mudou-as de sítio sem lhes mexer, e três
níveis acima de `bench/results/1.1.1/scripts/` é `bench/results` — onde não há `runs/`
nem `framebench`. Ninguém deu por isso porque nenhuma delas foi corrida desde então, e
a primeira coisa que cada uma faz é exactamente o trabalho que o pack precisa de fazer.

Subir até haver um directório com `runs/` e `bench/` não é adivinhação: é a única
definição de "repo" que estes scripts têm, e vale a qualquer profundidade.
"""
import os


def root(start_file: str) -> str:
    d = os.path.dirname(os.path.abspath(start_file))
    while d != os.sep:
        if os.path.isdir(os.path.join(d, "runs")) and os.path.isdir(os.path.join(d, "bench")):
            return d
        d = os.path.dirname(d)
    raise SystemExit(f"repo nao encontrado a partir de {start_file}: "
                     "procurou-se um directorio com runs/ e bench/ e nao se achou")
