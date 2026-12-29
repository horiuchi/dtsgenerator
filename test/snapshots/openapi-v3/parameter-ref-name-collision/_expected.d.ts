declare namespace Components {
    namespace Parameters {
        export type Dash = number;
        export type Id = string;
        export type IdPathName = number;
        export type Underscore = string;
    }
    export interface PathParameters {
        Id?: Parameters.Id;
    }
    export interface QueryParameters {
        IdPathName?: Parameters.IdPathName;
        Underscore?: Parameters.Underscore;
        Dash?: Parameters.Dash;
    }
}
declare namespace Paths {
    namespace Refs {
        namespace Parameters {
            export type AB = Components.Parameters.Dash;
            export type AB2 = Components.Parameters.Underscore;
            export type IdPath = Components.Parameters.IdPathName;
            export type IdPath2 = Components.Parameters.Id;
            export type IdQuery = number;
        }
        export interface PathParameters {
            id: Parameters.IdPath2;
        }
        export interface QueryParameters {
            a_b?: Parameters.AB2;
            idPath?: Parameters.IdPath;
            "a-b"?: Parameters.AB;
            id?: Parameters.IdQuery;
        }
        namespace Responses {
            export interface $200 {
            }
        }
    }
    namespace Several {
        export interface HeaderParameters {
            IdPath2?: Parameters.IdPath2;
        }
        namespace Parameters {
            export type IDPath = boolean;
            export type IdPath = Components.Parameters.Id;
            export type IdPath2 = number;
            export type IdQuery = boolean;
            export type IdQuery2 = number;
        }
        export interface PathParameters {
            id: Parameters.IdPath;
        }
        export interface QueryParameters {
            "id-query"?: Parameters.IdQuery;
            id?: Parameters.IdQuery2;
            "ID.path"?: Parameters.IDPath;
        }
        namespace Responses {
            export interface $200 {
            }
        }
    }
    namespace Suffix {
        namespace Parameters {
            export type IdPath = boolean;
            export type IdPath2 = Components.Parameters.Id;
            export type IdQuery = number;
        }
        export interface PathParameters {
            id: Parameters.IdPath2;
        }
        export interface QueryParameters {
            id?: Parameters.IdQuery;
            id_path?: Parameters.IdPath;
        }
        namespace Responses {
            export interface $200 {
            }
        }
    }
}
