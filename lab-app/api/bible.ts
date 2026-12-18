import {createBibleHandler} from "../server/api-bible";

export default {fetch: createBibleHandler(process.env)};
