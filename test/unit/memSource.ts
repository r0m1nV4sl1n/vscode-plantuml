import { FileSource } from '../../src/plantuml/navigation/includeGraph';

export const files: { [f: string]: string } = {
    '/root/main.puml': '@startuml\n!include a.puml\n$toto()\n!include b.puml\n@enduml',
    '/root/a.puml': '!include nested.puml\n!procedure $toto()\n!endprocedure',
    '/root/nested.puml': '!$deep = 1',
    '/root/b.puml': '!procedure $toto()\n!endprocedure\n!include <C4/C4>\n!include https://x/y.puml\n!include missing.puml\n!$afterMissing = 1',
    '/root/loop1.puml': '!include loop2.puml\n!$l1 = 1',
    '/root/loop2.puml': '!include loop1.puml\n!$l2 = 1',
    '/root/sub.puml': '!$outside = 1\n!startsub PART\n!$inside = 1\n!endsub',
    '/root/usesub.puml': '!includesub sub.puml!PART',
    '/root/two.puml': '@startuml\n!procedure $one()\n!endprocedure\n@enduml\n@startuml\n!procedure $two()\n!endprocedure\n@enduml',
    '/root/onlya.puml': '@startuml\n!include a.puml\n$toto()\n@enduml',
    '/root/other.puml': '!procedure $toto()\n!endprocedure',
};

export const mem: FileSource = {
    resolve: (target: string) => files['/root/' + target] !== undefined ? '/root/' + target : undefined,
    read: (file: string) => files[file],
};
