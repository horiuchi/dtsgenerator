declare namespace Components {
    namespace Schemas {
        export interface MicrosoftAspNetCoreMvcProblemDetails {
            [name: string]: {
                [key: string]: any;
            } | unknown;
            type: string;
            title: string;
            status: number | null; // int32
            detail: string;
            instance: string;
        }
    }
}
