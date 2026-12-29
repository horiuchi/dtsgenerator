declare namespace Components {
    namespace Parameters {
        export type Lang = string;
        export type Limit = number;
        export type PetId = number; // int64
    }
    export interface PathParameters {
        PetId?: Parameters.PetId /* int64 */;
    }
    export interface QueryParameters {
        Limit?: Parameters.Limit;
        Lang?: Parameters.Lang;
    }
}
declare namespace Paths {
    namespace FindPetById {
        namespace Parameters {
            export type Id = Components.Parameters.PetId /* int64 */;
            export type Limit = Components.Parameters.Limit;
        }
        export interface PathParameters {
            id: Parameters.Id;
        }
        export interface QueryParameters {
            limit?: Parameters.Limit;
        }
        namespace Responses {
            export interface $200 {
            }
        }
    }
    namespace Pets$Id {
        namespace Parameters {
            export type Lang = Components.Parameters.Lang;
        }
        export interface QueryParameters {
            lang?: Parameters.Lang;
        }
    }
}
